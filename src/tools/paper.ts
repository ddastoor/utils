// Printable Paper (potentials #97; the owner, 21 Nov 2026: "graph (1 / 2 / 5 mm), dotted, isometric, hexagonal, music staff, calligraphy and
// handwriting guides, kids' letter-tracing sheets (A – Z, 0 – 9, cursive), planner pages (day, week, month, to-do) → a PDF at the exact size
// (A4, A5, Letter) with margins for a binder"). The pages are src/lib/paper.ts's: the preview draws them on a canvas, Save writes the same
// lines with MuPDF. The tracing letters are the Hershey fonts' single strokes (src/lib/strokefonts.json, fetched with the first tracing
// sheet); words in Noto Sans (on the site). Nothing leaves the device.
import { h, ic, card, note, actions, errMsg, select, segmented, field, input, textarea, toggle, saveButtons, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import { isMobile } from '../platform';
import * as P from '../lib/paper';
import './paper.css';

/** kept while the page is open */
const kept: P.Opts = structuredClone(P.DEFAULTS);
let keptPage = 0, keptZoom: 'page' | 'close' = 'page';
const US = /^en-(US|CA|PH)|^es-(MX|US)/i.test(navigator.language || '');
if (US) kept.size = 'letter';

const KINDS: Array<[P.Kind, string, string]> = [
  ['graph', 'Graph', 'Grid3x3'], ['dots', 'Dot grid', 'Grip'], ['lined', 'Lined', 'NotebookText'], ['isometric', 'Isometric', 'Triangle'], ['hex', 'Hexagons', 'Hexagon'],
  ['music', 'Music', 'Music'], ['handwriting', 'Handwriting', 'PenLine'], ['calligraphy', 'Calligraphy', 'Feather'], ['tracing', 'Letter tracing', 'Baseline'], ['planner', 'Planner', 'CalendarDays'],
];
const IN = 25.4;
const COLOURS: Array<[string, string]> = [['#a9b4c2', 'Light blue-grey'], ['#8a8a8a', 'Grey'], ['#8ab4e8', 'Light blue'], ['#7fbf8f', 'Green'], ['#e8a0b0', 'Pink'], ['#000000', 'Black']];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** a counter the tests wait on (data-<key>) */
const bump = (el: HTMLElement, k: string) => { el.dataset[k] = String(+(el.dataset[k] || 0) + 1); };

// the fonts: Noto Sans for words (the preview's FontFace, the PDF's bytes), the stroke fonts for tracing — each fetched once, on first use
const fontUrl = (f: string) => new URL(`vendor/fonts/${f}`, document.baseURI).href;
let notoBytes: Promise<{ regular: Uint8Array; bold: Uint8Array }> | null = null;
const loadNotoBytes = () => (notoBytes ||= Promise.all(['NotoSans_400Regular.ttf', 'NotoSans_700Bold.ttf'].map((f) => fetch(fontUrl(f)).then((r) => { if (!r.ok) throw new Error('Could not load the font for the words — check the connection and try again.'); return r.arrayBuffer(); })))
  .then(([a, b]) => ({ regular: new Uint8Array(a), bold: new Uint8Array(b) })).catch((e) => { notoBytes = null; throw e; }));
let notoFace: Promise<void> | null = null;
const FAMILY = 'SU Paper Noto';
const loadNotoFace = () => (notoFace ||= Promise.all([['NotoSans_400Regular.ttf', '400'], ['NotoSans_700Bold.ttf', '700']].map(async ([f, weight]) => {
  const face = new FontFace(FAMILY, `url(${fontUrl(f)})`, { weight });
  await face.load(); document.fonts.add(face);
})).then(() => undefined).catch((e) => { notoFace = null; throw e; }));
let strokeFonts: Promise<P.StrokeFonts> | null = null;
const loadStrokeFonts = () => (strokeFonts ||= import('../lib/strokefonts.json').then((m) => (m.default || m) as unknown as P.StrokeFonts).catch((e) => { strokeFonts = null; throw e; }));

/** a length chosen from presets, or typed ("Other") — in mm */
function lengthField(label: string, presets: Array<[number, string]>, value: () => number, set: (v: number) => void, lim: [number, number], hint?: string) {
  const match = () => presets.find(([v]) => Math.abs(v - value()) < 0.001);
  const sel = select<string>([...presets.map(([v, l]) => [String(v), l] as [string, string]), ['other', 'Other (mm)…']], match() ? String(match()![0]) : 'other', (v) => {
    other.hidden = v !== 'other';
    if (v !== 'other') set(+v); else other.focus();
  }, label);
  const other = input({ type: 'number', value: +value().toFixed(2), min: lim[0], max: lim[1], step: 0.1, onInput: (v, el) => {
    const n = +v;
    el.setCustomValidity(Number.isFinite(n) && n >= lim[0] && n <= lim[1] ? '' : `From ${lim[0]} to ${lim[1]} mm.`);
    if (Number.isFinite(n) && n >= lim[0] && n <= lim[1]) set(n);
  } });
  other.setAttribute('aria-label', `${label} in millimetres`);
  other.hidden = !!match();
  return field(label, h('div', { class: 'pp-len' }, sel, other), hint);
}

export const mount: Mount = (root) => {
  let alive = true, built: P.Built | null = null, err = '', drawSeq = 0;
  if (!kept.plan.start) kept.plan.start = todayIso();
  const o = kept;

  // ---------------------------------------------------------------- the kind of paper
  const tiles = h('div', { class: 'pp-kinds', role: 'radiogroup', 'aria-label': 'Kind of paper' });
  const renderTiles = () => {
    tiles.replaceChildren(...KINDS.map(([k, label, icon]) => h('button', {
      type: 'button', role: 'radio', class: ['pp-kind', o.kind === k && 'on'], 'aria-checked': String(o.kind === k), tabindex: o.kind === k ? 0 : -1, 'data-kind': k,
      onclick: () => choose(k),
    }, ic(icon), h('span', null, label))));
  };
  const choose = (k: P.Kind, focus = false) => {
    if (o.kind !== k) {
      o.kind = k; keptPage = 0;
      if (k === 'tracing' && o.header === 'none') o.header = 'name';
    }
    renderTiles(); renderOptions(); renderPage(); update();
    if (focus) (tiles.querySelector('[aria-checked="true"]') as HTMLElement)?.focus();
  };
  tiles.addEventListener('keydown', (e) => {
    const i = KINDS.findIndex(([k]) => k === o.kind), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); choose(KINDS[e.key === 'Home' ? 0 : KINDS.length - 1][0], true); return; }
    if (!d) return;
    e.preventDefault(); choose(KINDS[(i + d + KINDS.length) % KINDS.length][0], true);
  });

  // ---------------------------------------------------------------- each kind's options
  const optBox = h('div', { class: 'stack pp-opts' });
  const changed = () => { keptPage = Math.min(keptPage, 999); update(); };
  const renderOptions = () => {
    const f: HTMLElement[] = [];
    switch (o.kind) {
      case 'graph':
        f.push(lengthField('Squares', [[1, '1 mm'], [2, '2 mm'], [2.5, '2.5 mm'], [5, '5 mm'], [10, '10 mm'], [IN / 4, '¼ inch'], [IN / 5, '⅕ inch'], [IN / 8, '⅛ inch']], () => o.graph.spacing, (v) => {
          o.graph.spacing = v;
          const auto = Math.abs(v - 1) < 1e-6 ? 10 : Math.abs(v - 2) < 1e-6 ? 5 : Math.abs(v - 2.5) < 1e-6 ? 4 : Math.abs(v - IN / 4) < 1e-6 ? 4 : Math.abs(v - IN / 5) < 1e-6 ? 5 : Math.abs(v - IN / 8) < 1e-6 ? 8 : 0;
          o.graph.every = auto; everySel.value = String(auto); changed();
        }, [0.5, 50]));
        const everySel = select<string>([['0', 'None'], ['2', 'Every 2 squares'], ['4', 'Every 4 squares'], ['5', 'Every 5 squares'], ['8', 'Every 8 squares'], ['10', 'Every 10 squares']], String(o.graph.every), (v) => { o.graph.every = +v; changed(); }, 'Heavier lines');
        f.push(field('Heavier lines', everySel, 'Every 10 squares on 1 mm paper also draws one halfway (5 mm), as engineering paper does.'));
        break;
      case 'dots':
        f.push(lengthField('Dots apart', [[2.5, '2.5 mm'], [4, '4 mm'], [5, '5 mm (bullet journal)'], [6, '6 mm'], [8, '8 mm'], [10, '10 mm'], [IN / 4, '¼ inch'], [IN / 5, '⅕ inch']], () => o.dots.spacing, (v) => { o.dots.spacing = v; changed(); }, [1, 50]));
        f.push(field('Dot size', select<string>([['0.3', 'Fine (0.3 mm)'], ['0.5', 'Medium (0.5 mm)'], ['0.8', 'Bold (0.8 mm)']], String(o.dots.dot), (v) => { o.dots.dot = +v; changed(); }, 'Dot size')));
        break;
      case 'lined':
        f.push(lengthField('Lines apart', [[IN * 11 / 32, 'Wide ruled (8.7 mm)'], [IN * 9 / 32, 'College ruled (7.1 mm)'], [IN / 4, 'Narrow ruled (6.35 mm)'], [6, '6 mm'], [8, '8 mm'], [10, '10 mm']], () => o.lined.spacing, (v) => { o.lined.spacing = v; changed(); }, [3, 30]));
        f.push(field('Layout', segmented<P.Opts['lined']['style']>([['plain', 'Plain'], ['margin', 'Margin line'], ['cornell', 'Cornell notes']], o.lined.style, (v) => { o.lined.style = v; changed(); })));
        break;
      case 'isometric':
        f.push(lengthField('Triangle side', [[5, '5 mm'], [10, '10 mm'], [IN / 4, '¼ inch'], [IN / 2, '½ inch']], () => o.iso.side, (v) => { o.iso.side = v; changed(); }, [2, 50]));
        f.push(field('Drawn as', segmented<'lines' | 'dots'>([['lines', 'Lines'], ['dots', 'Dots']], o.iso.style, (v) => { o.iso.style = v; changed(); })));
        f.push(field('Lines', segmented<'vertical' | 'horizontal'>([['vertical', 'Upright (isometric drawing)'], ['horizontal', 'Across (triangle grid)']], o.iso.turn, (v) => { o.iso.turn = v; changed(); })));
        break;
      case 'hex':
        f.push(lengthField('Side of a hexagon', [[3, '3 mm'], [5, '5 mm'], [6, '6 mm'], [10, '10 mm'], [IN / 4, '¼ inch'], [IN / 2, '½ inch']], () => o.hex.side, (v) => { o.hex.side = v; changed(); }, [2, 60]));
        f.push(field('Hexagons', segmented<'flat' | 'pointy'>([['flat', 'Flat top'], ['pointy', 'Pointed top']], o.hex.turn, (v) => { o.hex.turn = v; changed(); })));
        break;
      case 'music':
        f.push(field('Staves', select<P.Opts['music']['kind']>([['staff', 'Staves (5 lines)'], ['grand', 'Grand staves (piano)'], ['stafftab', 'Staff with guitar tablature'], ['tab6', 'Guitar tablature (6 lines)'], ['tab4', 'Bass tablature (4 lines)']], o.music.kind, (v) => { o.music.kind = v; changed(); }, 'Staves')));
        f.push(field('Staff height', select<string>([['10', 'Large (10 mm — beginners)'], ['8', 'Standard (8 mm)'], ['7', 'Medium (7 mm)'], ['6', 'Small (6 mm)']], String(o.music.height), (v) => { o.music.height = +v; changed(); }, 'Staff height'), 'From the top line to the bottom one.'));
        f.push(field('Bar lines', select<string>([['0', 'None'], ['2', '2 bars a line'], ['3', '3 bars a line'], ['4', '4 bars a line']], String(o.music.bars), (v) => { o.music.bars = +v; changed(); }, 'Bar lines')));
        break;
      case 'handwriting':
        f.push(field('Lines', select<P.Opts['hand']['style']>([['three', 'Three lines (dashed middle)'], ['four', 'Four lines'], ['india', 'Indian four-line copybook (red and blue)']], o.hand.style, (v) => { o.hand.style = v; changed(); }, 'Lines')));
        f.push(field('Letter height', select<string>([['20', 'Big: 20 mm (age 3 – 5)'], ['15', '15 mm'], ['12', '12 mm'], ['10', '10 mm'], ['8', '8 mm'], ['6', 'Small: 6 mm (adults)']], String(o.hand.height), (v) => { o.hand.height = +v; changed(); }, 'Letter height'), 'A capital letter\'s height: from the top line to the baseline.'));
        if (o.hand.style === 'india') f.push(note('The copybook\'s lines are red and blue whatever colour is chosen below.', 'info'));
        break;
      case 'calligraphy': {
        const H = P.HANDS[o.callig.hand];
        f.push(field('Hand', select<P.HandId>(Object.entries(P.HANDS).map(([k, v]) => [k as P.HandId, `${v.name} — ${v.broad ? `x-height ${v.x} nib widths` : `${v.asc} : ${v.x} : ${v.desc}`}${v.slant ? `, ${90 - v.slant}° slant` : ''}`]), o.callig.hand, (v) => { o.callig.hand = v; renderOptions(); changed(); }, 'Hand')));
        if (H.broad) f.push(lengthField('Nib width', [[1, '1 mm'], [1.5, '1.5 mm'], [2, '2 mm'], [2.4, '2.4 mm (Pilot Parallel)'], [3, '3 mm'], [3.8, '3.8 mm (Pilot Parallel)'], [5, '5 mm'], [6, '6 mm (Pilot Parallel)']], () => o.callig.nib, (v) => { o.callig.nib = v; changed(); }, [0.5, 15], 'The ladder at each line\'s start is the nib\'s width stacked: check it against your pen.'));
        else f.push(lengthField('x-height', [[3, '3 mm'], [4, '4 mm'], [5, '5 mm'], [6, '6 mm'], [7, '7 mm'], [8, '8 mm'], [10, '10 mm']], () => o.callig.x, (v) => { o.callig.x = v; changed(); }, [2, 30], `Ascenders and descenders ${H.asc / H.x} and ${H.desc / H.x} times the x-height.`));
        if (H.slant) f.push(toggle(`Slant lines (${90 - H.slant}° from the line)`, o.callig.slant, (v) => { o.callig.slant = v; changed(); }));
        break;
      }
      case 'tracing': {
        f.push(field('Letters', select<P.Opts['trace']['content']>([['caps', 'Capitals A – Z'], ['small', 'Small letters a – z'], ['pairs', 'Both: Aa – Zz'], ['digits', 'Numbers 0 – 9'], ['words', 'Words or names of your own']], o.trace.content, (v) => { o.trace.content = v; renderOptions(); changed(); }, 'Letters')));
        if (o.trace.content === 'words') {
          const ta = textarea({ value: o.trace.words, rows: 4, placeholder: 'One a line: a name, sight words, a short sentence …', onInput: (v) => { o.trace.words = v; changed(); } });
          ta.setAttribute('maxlength', '3000'); ta.setAttribute('aria-label', 'Words to trace');
          f.push(field('Words to trace', ta, 'Latin letters (English, French, Spanish, German …).'));
        }
        f.push(field('Style', segmented<'print' | 'cursive'>([['print', 'Print'], ['cursive', 'Cursive']], o.trace.style, (v) => { o.trace.style = v; changed(); })));
        f.push(field('Letter size', select<string>([['30', 'Biggest: 30 mm (age 3 – 4)'], ['25', '25 mm'], ['20', '20 mm'], ['15', '15 mm'], ['10', 'Small: 10 mm']], String(o.trace.size), (v) => { o.trace.size = +v; changed(); }, 'Letter size'), 'A capital letter\'s height.'));
        f.push(field('Rows for each', select<string>([['1', '1 row'], ['2', '2 rows'], ['3', '3 rows']], String(o.trace.rows), (v) => { o.trace.rows = +v; changed(); }, 'Rows for each')));
        f.push(field('Copies to trace', segmented<'dots' | 'dashes' | 'grey'>([['dots', 'Dots'], ['dashes', 'Dashes'], ['grey', 'Light grey']], o.trace.look, (v) => { o.trace.look = v; changed(); })));
        f.push(toggle('Leave room to write without help (a model and two copies a row)', o.trace.free, (v) => { o.trace.free = v; changed(); }));
        // the Hershey fonts ask for their acknowledgement to go with them
        f.push(h('p', { class: 'muted small' }, 'The letters are the Hershey fonts\' single strokes, created by Dr. A. V. Hershey at the U.S. National Bureau of Standards (data format by James Hurt; SVG fonts by Windell H. Oskay of Evil Mad Scientist).'));
        break;
      }
      case 'planner': {
        const what = o.plan.page;
        f.push(field('Page', segmented<P.Opts['plan']['page']>([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['todo', 'To-do list']], what, (v) => { o.plan.page = v; renderOptions(); changed(); })));
        if (what !== 'todo') {
          const date = input({ type: 'date', value: o.plan.start, onInput: (v) => { o.plan.start = v; changed(); } });
          date.setAttribute('aria-label', what === 'month' ? 'The first month' : 'The first date');
          f.push(field(what === 'month' ? 'From the month of' : what === 'week' ? 'From the week of' : 'From', date));
        }
        const max = what === 'day' ? 366 : what === 'week' ? 106 : what === 'month' ? 60 : 100;
        const cnt = input({ type: 'number', value: what === 'todo' ? o.pages : o.plan.count, min: 1, max, step: 1, onInput: (v, el) => {
          const n = Math.round(+v), okN = Number.isFinite(n) && n >= 1 && n <= max;
          el.setCustomValidity(okN ? '' : `From 1 to ${max}.`);
          if (okN) { if (what === 'todo') o.pages = n; else o.plan.count = n; changed(); }
        } });
        cnt.setAttribute('aria-label', `How many ${{ day: 'days', week: 'weeks', month: 'months', todo: 'pages' }[what]}`);
        f.push(field(`How many ${{ day: 'days', week: 'weeks', month: 'months', todo: 'pages' }[what]}`, cnt, `One a page, at most ${max}.`));
        if (what !== 'todo' && what !== 'day') f.push(field('Weeks start on', segmented<'mon' | 'sun'>([['mon', 'Monday'], ['sun', 'Sunday']], o.plan.monday ? 'mon' : 'sun', (v) => { o.plan.monday = v === 'mon'; changed(); })));
        if (what === 'day') {
          const hours = Array.from({ length: 25 }, (_, i) => [String(i), o.plan.h24 ? `${String(i % 24).padStart(2, '0')}:00` : `${i % 12 || 12} ${i % 24 < 12 ? 'am' : 'pm'}`] as [string, string]);
          f.push(h('div', { class: 'pp-two' },
            field('Day starts', select<string>(hours.slice(0, 23), String(o.plan.from), (v) => { o.plan.from = +v; if (o.plan.to <= o.plan.from) o.plan.to = o.plan.from + 1; renderOptions(); changed(); }, 'Day starts')),
            field('Day ends', select<string>(hours.slice(o.plan.from + 1), String(o.plan.to), (v) => { o.plan.to = +v; changed(); }, 'Day ends'))));
          f.push(toggle('24-hour clock', o.plan.h24, (v) => { o.plan.h24 = v; renderOptions(); changed(); }));
        }
        break;
      }
    }
    optBox.replaceChildren(...f);
  };

  // ---------------------------------------------------------------- the page
  const pageBox = h('div', { class: 'stack pp-page' });
  const renderPage = () => {
    const f: HTMLElement[] = [];
    f.push(h('div', { class: 'pp-two' },
      field('Paper', select<P.SizeId>(Object.entries(P.SIZES).map(([k, s]) => [k as P.SizeId, `${s.name} (${+s.w.toFixed(1)} × ${+s.h.toFixed(1)} mm)`]), o.size, (v) => { o.size = v; changed(); }, 'Paper')),
      field('Orientation', segmented<'p' | 'l'>([['p', 'Portrait'], ['l', 'Landscape']], o.landscape ? 'l' : 'p', (v) => { o.landscape = v === 'l'; changed(); }))));
    f.push(field('Margins', select<string>([['0', 'None (most printers leave 3 – 5 mm blank)'], ['5', 'Narrow: 5 mm'], ['10', 'Normal: 10 mm'], ['15', 'Wide: 15 mm'], ['20', 'Wider: 20 mm']], String(o.margin), (v) => { o.margin = +v; changed(); }, 'Margins')));
    const holes = field('Punch holes', select<P.Opts['holes']>([['none', 'None'], ['iso2', '2 holes, 80 mm apart (ISO)'], ['iso4', '4 holes, 80 mm apart'], ['us3', '3 holes, 4¼ in apart (US)']], o.holes, (v) => { o.holes = v; changed(); }, 'Punch holes'), 'Their places marked lightly at the binding edge, to punch by.');
    const width = field('Binding margin width', select<string>([['10', '10 mm more'], ['15', '15 mm more'], ['20', '20 mm more'], ['25', '25 mm more']], String(o.binderMm), (v) => { o.binderMm = +v; changed(); }, 'Binding margin width'));
    holes.hidden = width.hidden = o.binder === 'none';
    f.push(field('For a binder or file', select<P.Opts['binder']>([['none', 'No binding margin'], ['left', 'A wider margin on the left'], ['both', 'Two-sided: left on odd pages, right on even']], o.binder, (v) => {
      o.binder = v; holes.hidden = width.hidden = v === 'none'; if (v === 'none') o.holes = 'none'; changed();
    }, 'For a binder or file')), width, holes);
    // the lines' colour: swatches (a radio group) and any colour
    const any = h('input', { type: 'color', class: 'pp-any', value: o.color, 'aria-label': 'Any colour' }) as HTMLInputElement;
    const sw = h('div', { class: 'pp-swatches', role: 'radiogroup', 'aria-label': 'Colour of the lines' });
    const drawSw = () => sw.replaceChildren(...COLOURS.map(([c, name]) => h('button', { type: 'button', role: 'radio', class: 'pp-sw', 'aria-checked': String(o.color === c), 'aria-label': name, title: name, style: `--c:${c}`,
      onclick: () => { o.color = c; any.value = c; drawSw(); changed(); } })));
    drawSw();
    any.addEventListener('input', () => { o.color = any.value; drawSw(); changed(); });
    f.push(field('Colour of the lines', h('div', { class: 'pp-colours' }, sw, any)));
    f.push(field('Line weight', select<string>([['0.1', 'Fine (0.1 mm)'], ['0.15', 'Thin (0.15 mm)'], ['0.25', 'Medium (0.25 mm)'], ['0.4', 'Bold (0.4 mm)']], String(o.weight), (v) => { o.weight = +v; changed(); }, 'Line weight')));
    if (o.kind !== 'tracing' && o.kind !== 'planner') {
      const n = input({ type: 'number', value: o.pages, min: 1, max: 200, step: 1, onInput: (v, el) => {
        const k = Math.round(+v), okN = Number.isFinite(k) && k >= 1 && k <= 200;
        el.setCustomValidity(okN ? '' : 'From 1 to 200.'); if (okN) { o.pages = k; changed(); }
      } });
      n.setAttribute('aria-label', 'Pages');
      f.push(field('Pages', n, 'Pages drawn alike share their drawing in the PDF: 100 pages stay small.'));
    }
    if (o.kind !== 'planner') f.push(field('At the top', select<P.Opts['header']>([['none', 'Nothing'], ['name', 'Name and date'], ['title', 'A title line']], o.header, (v) => { o.header = v; changed(); }, 'At the top')));
    f.push(toggle('Page numbers', o.numbers, (v) => { o.numbers = v; changed(); }));
    f.push(toggle('A 100 mm line at the foot, to check the printer\'s scale', o.check, (v) => { o.check = v; changed(); }));
    pageBox.replaceChildren(...f);
  };

  // ---------------------------------------------------------------- the preview
  const canvas = h('canvas', { class: 'pp-canvas', role: 'img' }) as HTMLCanvasElement;
  const paper = h('div', { class: 'pp-paper' }, canvas);
  const scroller = h('div', { class: 'pp-scroll' }, paper);
  const pageLine = h('span', { class: 'pp-pageno', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'btn btn-secondary btn-small pp-nav', 'aria-label': 'Previous page', onclick: () => { keptPage--; draw(); } }, ic('ChevronLeft'));
  const next = h('button', { type: 'button', class: 'btn btn-secondary btn-small pp-nav', 'aria-label': 'Next page', onclick: () => { keptPage++; draw(); } }, ic('ChevronRight'));
  const zoom = segmented<'page' | 'close'>([['page', 'Whole page'], ['close', 'Close up']], keptZoom, (v) => { keptZoom = v; draw(); });
  const info = h('div', { class: 'pp-info muted small', role: 'status' });
  const said = h('div', { class: 'stack pp-said' });
  const done = h('div', { class: 'pp-done', role: 'status', 'aria-live': 'polite' });
  const saves = saveButtons(async () => {
    const b = built;
    if (!b?.pages.length) throw new Error(err || 'Nothing to save yet.');
    const { mupdf } = await import('../lib/pdf');
    const m = await mupdf(), words = b.pages.some((p) => p.words.length);
    const bytes = P.paperPdf(m, b, words ? await loadNotoBytes() : undefined);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    done.replaceChildren(note(`${b.file} — ${plural(b.pages.length, 'page')}, ${kb(blob.size)}. Print it at 100 % (“Actual size”), not “Fit to page”.`, 'ok'));
    bump(root, 'saved');
    return blob;
  }, () => built?.file || 'paper.pdf', 'Save PDF');
  saves.forEach((b) => b.setAttribute('data-save', ''));

  /** the page's primitives on the canvas: `s` px a mm */
  const paint = (ctx: CanvasRenderingContext2D, pg: P.Page, s: number) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pg.w * s, pg.h * s);
    for (const l of pg.layers) {
      ctx.strokeStyle = ctx.fillStyle = l.color;
      ctx.lineWidth = l.width * s;
      ctx.lineCap = l.round ? 'round' : 'butt';
      ctx.lineJoin = l.round ? 'round' : 'miter';
      ctx.setLineDash(l.dash ? l.dash.map((v) => v * s) : []);
      ctx.beginPath();
      const v = l.lines || [];
      for (let i = 0; i + 3 < v.length; i += 4) { ctx.moveTo(v[i] * s, v[i + 1] * s); ctx.lineTo(v[i + 2] * s, v[i + 3] * s); }
      for (const p of l.polys || []) { ctx.moveTo(p[0] * s, p[1] * s); for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i] * s, p[i + 1] * s); }
      ctx.stroke();
      ctx.setLineDash([]);
      if (l.dots?.length) {
        ctx.beginPath();
        const r = (l.width * s) / 2, d = l.dots;
        for (let i = 0; i + 1 < d.length; i += 2) { ctx.moveTo(d[i] * s + r, d[i + 1] * s); ctx.arc(d[i] * s, d[i + 1] * s, r, 0, Math.PI * 2); }
        ctx.fill();
      }
      const r = l.rects || [];
      if (r.length) { ctx.beginPath(); for (let i = 0; i + 3 < r.length; i += 4) ctx.rect(r[i] * s, r[i + 1] * s, r[i + 2] * s, r[i + 3] * s); if (l.fill) ctx.fill(); else ctx.stroke(); }
      const c = l.circles || [];
      if (c.length) {
        ctx.setLineDash(l.dash ? l.dash.map((x) => x * s) : []);
        ctx.beginPath(); for (let i = 0; i + 2 < c.length; i += 3) { ctx.moveTo((c[i] + c[i + 2]) * s, c[i + 1] * s); ctx.arc(c[i] * s, c[i + 1] * s, c[i + 2] * s, 0, Math.PI * 2); }
        if (l.fill) ctx.fill(); else ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    for (const w of pg.words) {
      const px = (w.size / P.MM) * s, tw = P.textWidth(w.text, w.size, w.bold) * s;
      ctx.font = `${w.bold ? 700 : 400} ${px}px "${FAMILY}", "Noto Sans", sans-serif`;
      (ctx as any).fontKerning = 'none';
      ctx.fillStyle = w.color || '#000000';
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      ctx.fillText(w.text, w.align === 'r' ? w.x * s - tw : w.align === 'c' ? w.x * s - tw / 2 : w.x * s, w.y * s);
    }
  };

  const draw = () => {
    const seq = ++drawSeq;
    const b = built?.pages.length ? built : null; // words to trace not typed yet: no page (the note says what to do)
    canvas.hidden = !b;
    if (!b) { pageLine.textContent = ''; prev.disabled = next.disabled = true; return; }
    keptPage = Math.max(0, Math.min(b.pages.length - 1, keptPage));
    const pg = b.pages[keptPage];
    prev.disabled = keptPage === 0; next.disabled = keptPage >= b.pages.length - 1;
    pageLine.textContent = `Page ${keptPage + 1} of ${b.pages.length}`;
    const go = () => {
      if (!alive || seq !== drawSeq) return;
      const close = keptZoom === 'close';
      // the whole page: as wide as the box (less its padding) and, beside the options on a wide screen, as tall as the window leaves room for
      const cs = getComputedStyle(scroller), avail = scroller.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const navh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navh')) || 0;
      const tall = matchMedia('(min-width: 1000px)').matches ? Math.max(300, window.innerHeight - navh - 240) * (pg.w / pg.h) : Infinity;
      const cssW = close ? pg.w * 4 : Math.floor(Math.max(120, Math.min(avail > 0 ? avail : 480, isMobile ? 640 : 560, tall)));
      const s = cssW / pg.w, dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.style.width = `${cssW}px`; canvas.style.height = `${pg.h * s}px`;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(pg.h * s * dpr);
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(ctx, pg, s);
      scroller.classList.toggle('close', close);
      canvas.setAttribute('aria-label', `Preview of page ${keptPage + 1} of ${b.pages.length}: ${b.title}`);
      canvas.dataset.page = String(keptPage); canvas.dataset.scale = String(s * dpr);
      bump(root, 'drawn');
    };
    if (pg.words.length) loadNotoFace().then(go, go); else go();
  };

  let raf = 0;
  const update = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(async () => {
      if (!alive) return;
      done.replaceChildren();
      try {
        const fonts = o.kind === 'tracing' ? await loadStrokeFonts() : undefined;
        if (!alive) return;
        built = P.build(o, fonts); err = '';
      } catch (e) { built = null; err = errMsg(e); }
      const b = built;
      said.replaceChildren(...(err ? [note(err, 'warn')] : (b?.notes || []).map((n) => note(n, 'info'))));
      saves.forEach((x) => { (x as HTMLButtonElement).disabled = !b?.pages.length; });
      const s = P.SIZES[o.size];
      info.textContent = b?.pages.length ? `${b.title} · ${plural(b.pages.length, 'page')} · ${+(o.landscape ? s.h : s.w).toFixed(1)} × ${+(o.landscape ? s.w : s.h).toFixed(1)} mm` : '';
      root.dataset.pages = String(b?.pages.length || 0);
      draw();
    });
  };

  // ---------------------------------------------------------------- the tab
  // a phone shows the preview right under the kinds; a wide screen beside the options (grid areas in paper.css)
  const kindsCard = card('Kind of paper', tiles), optsCard = card('Options', optBox), pageCard = card('The page', pageBox);
  kindsCard.classList.add('pp-a-kinds'); optsCard.classList.add('pp-a-opts'); pageCard.classList.add('pp-a-page');
  const right = h('div', { class: 'pp-right' },
    card('Preview', h('div', { class: 'pp-bar' }, prev, pageLine, next, zoom), scroller, info, said, done,
      note('Print at 100 % — in the print window choose “Actual size” (or scale 100 %), not “Fit to page”, or the squares and lines will not be the size they say. Most printers leave the outer 3 – 5 mm of a sheet blank.', 'info'),
      actions(...saves)));
  root.append(h('div', { class: 'pp-layout' }, kindsCard, right, optsCard, pageCard));
  renderTiles(); renderOptions(); renderPage();
  let seen = '';
  const resized = () => { // only when the box's width or the window's height changed (the canvas changes the box's height)
    const k = `${scroller.clientWidth}x${window.innerHeight}`;
    if (k === seen) return;
    seen = k; if (keptZoom === 'page' && built) draw();
  };
  const ro = new ResizeObserver(resized);
  ro.observe(scroller);
  window.addEventListener('resize', resized);
  update();
  onLeave('paper', () => { alive = false; ro.disconnect(); window.removeEventListener('resize', resized); cancelAnimationFrame(raf); });
};
