// Label & Sticker Sheets (potentials #18; the owner's row: "QR codes, barcodes or addresses laid out on standard A4 label sheets (e.g. 24 /
// 48 / 65 per page) → PDF to print"). The sheets are the manufacturers' published layouts (src/lib/labelsheets.json), or a sheet of
// one's own; what goes on the labels is a typed list, one label repeated, numbered labels, or a spreadsheet's rows through a template.
// The labels are src/lib/labels.ts's pages of vectors: the preview draws them on a canvas, Save writes the same with MuPDF. The codes are
// zint's (zxing-wasm, the QR Generator's engine), drawn as rectangles; the words in Noto Sans (on the site). Nothing leaves the device.
import { h, ic, card, note, actions, errMsg, select, segmented, field, input, textarea, toggle, saveButtons, filePicker, toast, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import { isMobile } from '../platform';
import * as L from '../lib/labels';
import { paintPage, pagesPdf } from '../lib/vecpage';
import { loadNotoBytes, loadNotoFace, NOTO_FAMILY } from '../lib/notofont';
import { checkBarcode, zintError } from '../lib/barcodes';
import './labels.css';

const US = /^en-(US|CA|PH)|^es-(MX|US)/i.test(navigator.language || '');
const IN = 25.4;
type Unit = 'mm' | 'in';
/** kept while the page is open */
const kept = {
  page: (US ? 'letter' : 'a4') as 'a4' | 'letter',
  sheetId: US ? '5160' : 'l7160',
  custom: null as L.Sheet | null,
  unit: (US ? 'in' : 'mm') as Unit,
  c: structuredClone(L.CONTENT) as L.Content,
  o: structuredClone(L.DEFAULTS) as Omit<L.Opts, 'sheet'>,
  edges: true,
  pageNo: 0,
  zoom: 'page' as 'page' | 'close',
  sheets: null as null | { names: string[]; rows: L.Table['rows'][]; index: number },
};
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const mm = (v: number) => `${+v.toFixed(2)} mm`;
const bump = (el: HTMLElement, k: string) => { el.dataset[k] = String(+(el.dataset[k] || 0) + 1); };

const CODES: Array<[L.CodeKind, string]> = [['none', 'No code'], ['QRCode', 'QR code'], ['DataMatrix', 'Data Matrix'], ['Code128', 'Code 128 (any Latin text)'],
  ['EAN13', 'EAN-13 (products)'], ['UPCA', 'UPC-A (products, US)'], ['EAN8', 'EAN-8'], ['Code39', 'Code 39'], ['ITF', 'ITF (Interleaved 2 of 5)']];
const CODE_NAME: Record<string, string> = Object.fromEntries(CODES.map(([k, v]) => [k, v.replace(/ \(.*\)$/, '')]));

// ---------------------------------------------------------------- the codes: zint (zxing-wasm), fetched with the first code
let zxReady: Promise<typeof import('zxing-wasm/full')> | null = null;
const zx = () => (zxReady ||= Promise.all([import('zxing-wasm/full'), import('zxing-wasm/full/zxing_full.wasm?url')]).then(async ([z, u]) => {
  await z.prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? u.default : prefix + p) }, fireImmediately: true });
  return z;
}).catch((e) => { zxReady = null; throw e; }));
const codeCache = new Map<string, L.Code | Error>();
/** every code the labels need, made once (a code that cannot be made: its reason) */
async function makeCodes(kind: L.CodeKind, texts: Set<string>, alive: () => boolean) {
  const todo = [...texts].filter((t) => !codeCache.has(L.codeKey(kind, t)));
  if (!todo.length) return;
  const z = await zx();
  for (const text of todo) {
    if (!alive()) return;
    let value = text, err = '';
    if (!L.TWO_D.includes(kind)) { const c = checkBarcode(kind, text); if (c.error) err = c.error; else value = c.value; }
    if (err) { codeCache.set(L.codeKey(kind, text), new Error(err)); continue; }
    const r = await z.writeBarcode(value, { format: kind, scale: 1, withHRT: true, options: L.TWO_D.includes(kind) ? L.utf8Opts(value) : '', ...(kind === 'QRCode' ? { ecLevel: 'M' } : {}) } as any);
    codeCache.set(L.codeKey(kind, text), r.error ? new Error(/too long|capacity|exceeds/i.test(r.error) ? `too much for one ${CODE_NAME[kind]}` : zintError(r.error)) : L.codeFromSvg(r.svg));
  }
}

export const mount: Mount = (root) => {
  let alive = true, built: L.Built | null = null, err = '', drawSeq = 0, buildSeq = 0;
  const { c, o } = kept;
  const sheet = (): L.Sheet => (kept.sheetId === 'custom' && kept.custom ? kept.custom : L.sheetById(kept.sheetId) || L.SHEETS.find((s) => s.page === kept.page)!);

  // ---------------------------------------------------------------- the sheet
  const sheetBox = h('div', { class: 'stack' });
  const customBox = h('div', { class: 'stack lb-custom' });
  const sheetInfo = h('p', { class: 'muted small lb-sheetinfo' });
  const renderSheet = () => {
    const list = L.SHEETS.filter((s) => s.page === kept.page);
    if (kept.sheetId !== 'custom' && !list.some((s) => s.id === kept.sheetId)) kept.sheetId = list[0].id;
    const sel = select<string>([...list.map((s) => [s.id, `${s.name} — ${s.check ? 'the size of ' : ''}${L.mainCode(s)}`] as [string, string]), ['custom', 'A sheet of your own…']], kept.sheetId, (v) => {
      if (v === 'custom' && !kept.custom) kept.custom = { ...sheet(), id: 'custom', name: 'Your own sheet', codes: '', use: undefined, page: kept.page, check: undefined };
      if (v === 'custom' && kept.custom) kept.custom.page = kept.page;
      kept.sheetId = v; o.start = Math.min(o.start, L.perSheet(sheet()) - 1); renderSheet(); renderPrint(); update();
    }, 'Sheet of labels');
    sheetBox.replaceChildren(
      field('Paper', segmented<'a4' | 'letter'>([['a4', 'A4'], ['letter', 'US Letter']], kept.page, (v) => {
        kept.page = v; kept.unit = v === 'letter' ? 'in' : 'mm'; if (kept.custom) kept.custom.page = v;
        if (kept.sheetId !== 'custom') kept.sheetId = L.SHEETS.find((s) => s.page === v)!.id;
        o.start = 0; renderSheet(); renderPrint(); update();
      })),
      field('Sheet of labels', sel, 'Find the code on the packet. Other makers\' sheets of a listed size (21 labels of 63.5 × 38.1 mm …) are made to the same layout — their packets often name the Avery code they match.'),
      sheetInfo, sheetCheck, customBox);
    renderCustom(); showSheetInfo();
  };
  const sheetCheck = h('div');
  const showSheetInfo = () => {
    const s = sheet(), own = kept.sheetId === 'custom', round = s.shape === 'circle' ? `round, ${mm(s.w)} across` : `${mm(s.w)} × ${mm(s.h)}${s.shape === 'round' ? ', rounded corners' : ''}`;
    sheetInfo.textContent = `${plural(L.perSheet(s), 'label')} a sheet: ${s.across} across × ${s.down} down, ${round}.${s.codes && !own && !s.check ? ` The same layout: ${s.codes}.` : ''}${s.use && !own ? ` For ${s.use}.` : ''}`;
    sheetCheck.replaceChildren(...(!own && s.check ? [note(s.check, 'warn')] : []));
  };
  const renderCustom = () => {
    customBox.hidden = kept.sheetId !== 'custom';
    if (customBox.hidden || !kept.custom) { customBox.replaceChildren(); return; }
    const s = kept.custom, k = kept.unit === 'in' ? IN : 1, unit = kept.unit === 'in' ? 'in' : 'mm';
    const num = (label: string, key: keyof L.Sheet, length: boolean, hint?: string) => {
      const el = input({ type: 'number', value: length ? +((s[key] as number) / k).toFixed(4) : (s[key] as number), min: 0, step: length ? (kept.unit === 'in' ? 0.0625 : 0.1) : 1, onInput: (v, inp) => {
        const n = +v;
        inp.setCustomValidity(v !== '' && Number.isFinite(n) && n >= 0 ? '' : 'A number, 0 or more.');
        if (v !== '' && Number.isFinite(n) && n >= 0) { (s as any)[key] = length ? n * k : Math.round(n); showSheetInfo(); renderPrint(); update(); }
      } });
      el.setAttribute('aria-label', `${label}${length ? ` (${unit})` : ''}`);
      return field(`${label}${length ? ` (${unit})` : ''}`, el, hint);
    };
    customBox.replaceChildren(
      note('Measure a sheet with a ruler, or copy the numbers from its packet or the maker\'s template page.', 'info'),
      field('Units', segmented<Unit>([['mm', 'Millimetres'], ['in', 'Inches']], kept.unit, (v) => { kept.unit = v; renderCustom(); })),
      h('div', { class: 'lb-grid' },
        num('Labels across', 'across', false), num('Labels down', 'down', false),
        num('Label width', 'w', true), num('Label height', 'h', true),
        num('Top margin', 'top', true, 'From the page\'s top edge to the first row\'s top.'), num('Left margin', 'left', true, 'From the page\'s left edge to the first label\'s left edge.'),
        num('Across, edge to edge', 'hp', true, 'From one label\'s left edge to the next one\'s (its width and the gap).'), num('Down, edge to edge', 'vp', true, 'From one row\'s top edge to the next row\'s (its height and the gap).')),
      field('Shape', segmented<L.Sheet['shape']>([['rect', 'Square corners'], ['round', 'Rounded corners'], ['circle', 'Round']], s.shape, (v) => { s.shape = v; if (v === 'round' && !s.radius) s.radius = 1.5; showSheetInfo(); update(); })));
  };

  // ---------------------------------------------------------------- what goes on the labels
  const contentBox = h('div', { class: 'stack' });
  const renderContent = () => {
    const f: HTMLElement[] = [field('Labels from', segmented<L.Source>([['list', 'A list'], ['same', 'One label, repeated'], ['numbered', 'Numbered'], ['table', 'A spreadsheet']], c.source, (v) => {
      c.source = v; if (c.source !== 'same' && c.holds === 'own') c.holds = 'all'; renderContent(); renderCode(); update();
    }))];
    if (c.source === 'list') {
      const ta = textarea({ value: c.list, rows: 9, onInput: (v) => { c.list = v; update(true); } });
      ta.setAttribute('aria-label', 'The labels');
      ta.maxLength = 400_000;
      f.push(field('The labels', ta, c.by === 'blocks' ? 'A blank line between two labels. Each line of a label is a line on it.' : 'A line a label. A row pasted from a spreadsheet: each cell a line of the label.'),
        field('Each label is', segmented<'blocks' | 'lines'>([['blocks', 'A block of lines'], ['lines', 'One line']], c.by, (v) => { c.by = v; renderContent(); update(); })));
    } else if (c.source === 'same') {
      const ta = textarea({ value: c.same, rows: 5, onInput: (v) => { c.same = v; update(true); } });
      ta.setAttribute('aria-label', 'The label');
      ta.maxLength = 4000;
      const n = input({ type: 'number', value: c.sheets, min: 1, max: 200, step: 1, onInput: (v, el) => {
        const k = Math.round(+v), ok = Number.isFinite(k) && k >= 1 && k <= 200;
        el.setCustomValidity(ok ? '' : 'From 1 to 200.'); if (ok) { c.sheets = k; update(); }
      } });
      n.setAttribute('aria-label', 'Sheets to fill');
      f.push(field('The label', ta, 'A return address, a name for school books, “Made with love” for jars …'), field('Sheets to fill', n, 'From the first label to print (Printing, below) to the end of each sheet.'));
    } else if (c.source === 'numbered') {
      const nn = c.num;
      const txt = (label: string, key: 'prefix' | 'suffix', ph: string) => { const el = input({ value: nn[key], placeholder: ph, onInput: (v) => { nn[key] = v; update(true); } }); el.setAttribute('aria-label', label); el.maxLength = 200; return field(label, el); };
      const int = (label: string, key: 'start' | 'count' | 'step' | 'digits', min: number, max: number, hint?: string) => {
        const el = input({ type: 'number', value: nn[key], min, max, step: 1, onInput: (v, inp) => {
          const k = Math.round(+v), ok = v !== '' && Number.isFinite(k) && k >= min && k <= max;
          inp.setCustomValidity(ok ? '' : `A whole number from ${min.toLocaleString('en-GB')} to ${max.toLocaleString('en-GB')}.`); if (ok) { nn[key] = k; update(); }
        } });
        el.setAttribute('aria-label', label);
        return field(label, el, hint);
      };
      const extra = textarea({ value: nn.lines, rows: 2, onInput: (v) => { nn.lines = v; update(true); } });
      extra.setAttribute('aria-label', 'Lines above the number'); extra.maxLength = 1000;
      f.push(h('div', { class: 'lb-grid' }, txt('Before the number', 'prefix', 'ASSET-'), txt('After the number', 'suffix', ''),
        int('First number', 'start', -1e12, 1e12), int('How many labels', 'count', 1, L.MAX_LABELS),
        int('Counting by', 'step', -1e6, 1e6, 'By 1: 1, 2, 3 … by 10: 10, 20, 30 …'), int('Digits', 'digits', 0, 15, 'Zeros in front: 4 digits make 7 into 0007.')),
      field('Lines above the number (on every label)', extra, 'Optional: “Property of …”, a department, a phone number.'));
      const sample = L.numberedLabels({ ...nn, count: 3 }).items.map((i) => i.code).join(', ');
      f.push(h('p', { class: 'muted small', 'data-numbers': '' }, sample ? `The numbers: ${sample} …` : ''));
    } else {
      f.push(filePicker({ accept: '.csv,.tsv,.txt,.xlsx,.xlsm,.xlsb,.xls,.ods,.json,text/csv', label: 'Open a spreadsheet', hint: 'Excel, LibreOffice, Google Sheets (downloaded), CSV — or drop it here', onFiles: (fs) => openTable(fs[0]) }));
      const t = c.table;
      if (t) {
        const bs = kept.sheets;
        if (bs && bs.names.length > 1) f.push(field('Sheet', select<string>(bs.names.map((n, i) => [String(i), n]), String(bs.index), (v) => {
          bs.index = +v; const rows = bs.rows[bs.index];
          c.table = { name: t.name, rows, header: L.looksLikeHeader(rows), template: '', codeTemplate: '' };
          c.table.template = L.defaultTemplate(c.table); c.table.codeTemplate = firstCol(c.table); renderContent(); renderCode(); update();
        }, 'Sheet')));
        const body = t.rows.length - (t.header ? 1 : 0);
        f.push(h('p', { class: 'muted small', 'data-table': '' }, `${t.name}: ${plural(body, 'row')}, ${plural(L.columnsOf(t).length, 'column')}.`));
        f.push(toggle('The first row holds the columns\' names', t.header, (v) => { t.header = v; t.template = L.defaultTemplate(t); t.codeTemplate = firstCol(t); renderContent(); renderCode(); update(); }));
        const tpl = textarea({ value: t.template, rows: 5, onInput: (v) => { t.template = v; update(true); } });
        tpl.setAttribute('aria-label', 'On each label'); tpl.maxLength = 4000;
        const chips = h('div', { class: 'lb-chips', role: 'group', 'aria-label': 'Put a column in' }, ...L.columnsOf(t).map((col) => {
          const tag = `{${col.name || col.letter}}`;
          return h('button', { type: 'button', class: 'btn btn-secondary btn-sm lb-chip', title: `Put ${tag} in`, onclick: () => {
            const at = tpl.selectionStart ?? tpl.value.length, end = tpl.selectionEnd ?? at;
            tpl.setRangeText(tag, at, end, 'end'); tpl.focus(); t.template = tpl.value; update();
          } }, tag);
        }));
        f.push(field('On each label', tpl, 'The columns in braces are each row\'s cells: {Name}, {City} {PIN} on one line. A line whose columns are all empty is left out.'), chips);
      }
    }
    contentBox.replaceChildren(...f);
  };
  const firstCol = (t: L.Table) => { const col = L.columnsOf(t)[0]; return col ? `{${col.name || col.letter}}` : ''; };
  let tableSeq = 0;
  const openTable = async (file: File) => {
    const my = ++tableSeq;
    try {
      const [{ sheetEngine }, { readSpreadsheet }] = await Promise.all([import('../wasm/sheet'), import('../lib/sheetdata')]);
      const sh = await sheetEngine(), bytes = new Uint8Array(await file.arrayBuffer());
      if (!alive || my !== tableSeq) return;
      const r = readSpreadsheet(bytes, file.name, sh);
      const sheets = r.book.sheets.filter((s) => s.rows.some((row) => row.some((x) => x !== null && x !== '')));
      if (!sheets.length) throw new Error(`${file.name} holds no data.`);
      const i = Math.max(0, sheets.findIndex((s) => !s.hidden));
      kept.sheets = { names: sheets.map((s) => s.name), rows: sheets.map((s) => s.rows), index: i };
      const rows = sheets[i].rows;
      c.table = { name: file.name, rows, header: L.looksLikeHeader(rows), template: '', codeTemplate: '' };
      c.table.template = L.defaultTemplate(c.table); c.table.codeTemplate = firstCol(c.table);
      renderContent(); renderCode(); update();
    } catch (e) { if (alive && my === tableSeq) toast(errMsg(e), 'err'); }
  };

  // ---------------------------------------------------------------- the code
  const codeBox = h('div', { class: 'stack' });
  const renderCode = () => {
    const f: HTMLElement[] = [field('Code', select<L.CodeKind>(CODES, o.code, (v) => { o.code = v; renderCode(); update(); }, 'Code'))];
    if (o.code !== 'none') {
      const twoD = L.TWO_D.includes(o.code);
      if (c.source === 'list' || c.source === 'same') {
        const opts: Array<[L.Holds, string]> = [['all', twoD ? 'All of the label\'s text' : 'The label\'s text, on one line'], ['first', 'Its first line'], ['last', 'Its last line']];
        if (c.source === 'same') opts.push(['own', 'A text of its own']);
        f.push(field('The code holds', select<L.Holds>(opts, c.holds, (v) => { c.holds = v; renderCode(); update(); }, 'The code holds')));
        if (c.holds === 'own') { const el = input({ value: c.own, placeholder: 'https://…', onInput: (v) => { c.own = v; update(true); } }); el.setAttribute('aria-label', 'The code\'s own text'); el.maxLength = 2000; f.push(field('The code\'s own text', el)); }
        if (c.holds === 'first' || c.holds === 'last') f.push(toggle(`Print the ${c.holds} line as text too`, c.showCodeLine, (v) => { c.showCodeLine = v; update(); }));
      } else if (c.source === 'numbered') {
        f.push(h('p', { class: 'muted small' }, 'The code holds the number with what is before and after it.'));
      } else if (c.table) {
        const el = input({ value: c.table.codeTemplate, onInput: (v) => { c.table!.codeTemplate = v; update(true); } });
        el.setAttribute('aria-label', 'The code holds'); el.maxLength = 2000;
        f.push(field('The code holds', el, 'Columns in braces, as on the label: {SKU}, or https://example.com/item/{ID}.'));
      }
      f.push(field('Where it goes', segmented<L.Opts['place']>([['beside', 'Beside the text'], ['above', 'Above the text'], ['alone', 'The code alone']], o.place, (v) => { o.place = v; update(); }), 'Above the text: the text under it is centred.'));
      if (!twoD) f.push(h('p', { class: 'muted small' }, 'Barcodes keep their shape; their digits are printed under them, as the code holds them.'));
    }
    codeBox.replaceChildren(...f);
  };

  // ---------------------------------------------------------------- the text
  const textBox = h('div', { class: 'stack' });
  const renderText = () => {
    textBox.replaceChildren(
      h('div', { class: 'lb-grid' },
        field('Text', segmented<'left' | 'center'>([['left', 'Left'], ['center', 'Centred']], o.align, (v) => { o.align = v; update(); })),
        field('Largest text', select<string>(['6', '7', '8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '36', '48'].map((v) => [v, `${v} pt`] as [string, string]), String(o.maxSize), (v) => { o.maxSize = +v; update(); }, 'Largest text'), 'Text that does not fit is made smaller, label by label.'),
        field('Space inside each label', select<string>([['1', '1 mm'], ['1.5', '1.5 mm'], ['2', '2 mm'], ['3', '3 mm'], ['4', '4 mm'], ['5', '5 mm']], String(o.pad), (v) => { o.pad = +v; update(); }, 'Space inside each label'))),
      toggle('The first line in bold', o.boldFirst, (v) => { o.boldFirst = v; update(); }));
  };

  // ---------------------------------------------------------------- printing
  const printBox = h('div', { class: 'stack' });
  const renderPrint = () => {
    const per = L.perSheet(sheet());
    o.start = Math.max(0, Math.min(per - 1, o.start));
    const start = input({ type: 'number', value: o.start + 1, min: 1, max: per, step: 1, onInput: (v, el) => {
      const k = Math.round(+v), ok = v !== '' && Number.isFinite(k) && k >= 1 && k <= per;
      el.setCustomValidity(ok ? '' : `From 1 to ${per}.`); if (ok) { o.start = k - 1; update(); }
    } });
    start.setAttribute('aria-label', 'Start at label'); start.dataset.start = '';
    const copies = input({ type: 'number', value: o.copies, min: 1, max: 1000, step: 1, onInput: (v, el) => {
      const k = Math.round(+v), ok = v !== '' && Number.isFinite(k) && k >= 1 && k <= 1000;
      el.setCustomValidity(ok ? '' : 'From 1 to 1,000.'); if (ok) { o.copies = k; update(); }
    } });
    copies.setAttribute('aria-label', 'Copies of each label');
    const nudge = (label: string, key: 'dx' | 'dy') => {
      const el = input({ type: 'number', value: o[key], min: -10, max: 10, step: 0.1, onInput: (v, inp) => {
        const n = +v, ok = v !== '' && Number.isFinite(n) && n >= -10 && n <= 10;
        inp.setCustomValidity(ok ? '' : 'From −10 to 10 mm.'); if (ok) { o[key] = n; update(); }
      } });
      el.setAttribute('aria-label', `${label} (mm)`);
      return field(`${label} (mm)`, el);
    };
    printBox.replaceChildren(
      h('div', { class: 'lb-grid' },
        field('Start at label', start, `A sheet with labels already used: 1 is the top left, ${per} the bottom right — or click a label on the preview.`),
        field('Copies of each label', copies, '3 prints each label three times, one after the other.')),
      toggle('Outlines of the labels (for a test print on plain paper)', o.outline, (v) => { o.outline = v; update(); }),
      h('details', { class: 'lb-more' }, h('summary', null, 'The printer prints a little off?'),
        h('p', { class: 'muted small' }, 'Print a test page with the outlines on plain paper, hold it against a sheet of labels up to the light, and move everything by what it is off: right and down are more, left and up are less.'),
        h('div', { class: 'lb-grid' }, nudge('Move right', 'dx'), nudge('Move down', 'dy'))));
  };

  // ---------------------------------------------------------------- the preview
  const canvas = h('canvas', { class: 'lb-canvas', role: 'img', 'aria-label': 'Preview of the labels' }) as HTMLCanvasElement; // named before the first drawing (axe found it nameless while the font loaded)
  const paper = h('div', { class: 'lb-paper' }, canvas);
  const scroller = h('div', { class: 'lb-scroll' }, paper);
  const pageLine = h('span', { class: 'lb-pageno', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'btn btn-secondary btn-small lb-nav', 'aria-label': 'Previous page', onclick: () => { kept.pageNo--; draw(); } }, ic('ChevronLeft'));
  const next = h('button', { type: 'button', class: 'btn btn-secondary btn-small lb-nav', 'aria-label': 'Next page', onclick: () => { kept.pageNo++; draw(); } }, ic('ChevronRight'));
  const zoom = segmented<'page' | 'close'>([['page', 'Whole page'], ['close', 'Close up']], kept.zoom, (v) => { kept.zoom = v; draw(); });
  const info = h('div', { class: 'lb-info muted small', role: 'status' });
  const said = h('div', { class: 'stack lb-said' });
  const done = h('div', { class: 'lb-done', role: 'status', 'aria-live': 'polite' });
  const saves = saveButtons(async () => {
    const b = built;
    if (!b?.pages.length) throw new Error(err || 'Nothing to save yet.');
    const { mupdf } = await import('../lib/pdf');
    const m = await mupdf(), words = b.pages.some((p) => p.words.length);
    const bytes = pagesPdf(m, b.pages, { title: b.title, creator: 'SuperUtils Label & Sticker Sheets', fonts: words ? await loadNotoBytes() : undefined });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    done.replaceChildren(note(`${b.file} — ${plural(b.pages.length, 'page')}, ${kb(blob.size)}. Print it at 100 % (“Actual size”), not “Fit to page”, on the labels' side of the sheet.`, 'ok'));
    bump(root, 'saved');
    return blob;
  }, () => built?.file || 'labels.pdf', 'Save PDF');
  saves.forEach((b) => b.setAttribute('data-save', ''));
  const edges = toggle('Show where the labels are (on the preview only)', kept.edges, (v) => { kept.edges = v; draw(); });

  const draw = () => {
    const seq = ++drawSeq;
    const b = built?.pages.length ? built : null;
    canvas.hidden = !b;
    if (!b) { pageLine.textContent = ''; prev.disabled = next.disabled = true; bump(root, 'drawn'); return; }
    kept.pageNo = Math.max(0, Math.min(b.pages.length - 1, kept.pageNo));
    const pg = b.pages[kept.pageNo], s0 = sheet();
    prev.disabled = kept.pageNo === 0; next.disabled = kept.pageNo >= b.pages.length - 1;
    pageLine.textContent = `Page ${kept.pageNo + 1} of ${b.pages.length}`;
    const go = () => {
      if (!alive || seq !== drawSeq) return;
      const close = kept.zoom === 'close';
      const cs = getComputedStyle(scroller), avail = scroller.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const navh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navh')) || 0;
      const tall = matchMedia('(min-width: 1000px)').matches ? Math.max(300, window.innerHeight - navh - 240) * (pg.w / pg.h) : Infinity;
      const cssW = close ? pg.w * 4 : Math.floor(Math.max(120, Math.min(avail > 0 ? avail : 480, isMobile ? 640 : 560, tall)));
      const s = cssW / pg.w, dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.style.width = `${cssW}px`; canvas.style.height = `${pg.h * s}px`;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(pg.h * s * dpr);
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintPage(ctx, pg, s, NOTO_FAMILY);
      if (kept.edges) overlay(ctx, s, s0, kept.pageNo === 0 ? o.start : 0);
      scroller.classList.toggle('close', close);
      canvas.setAttribute('aria-label', `Preview of page ${kept.pageNo + 1} of ${b.pages.length}: ${b.title}`);
      canvas.dataset.page = String(kept.pageNo); canvas.dataset.scale = String(s * dpr); canvas.dataset.css = String(s);
      bump(root, 'drawn');
    };
    if (pg.words.length) loadNotoFace().then(go, go); else go();
  };
  /** the labels' edges (light blue) and the labels already used (grey, "used") — drawn on the preview only, never in the PDF */
  const overlay = (ctx: CanvasRenderingContext2D, s: number, sh: L.Sheet, used: number) => {
    ctx.save();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(37, 99, 235, .45)'; ctx.setLineDash([]);
    L.labelBoxes(sh).forEach(([x, y, w, hh], i) => {
      x += o.dx; y += o.dy;
      ctx.beginPath();
      if (sh.shape === 'circle') ctx.arc((x + w / 2) * s, (y + hh / 2) * s, (Math.min(w, hh) / 2) * s, 0, Math.PI * 2);
      else ctx.rect(x * s, y * s, w * s, hh * s);
      if (i < used) {
        ctx.fillStyle = 'rgba(100, 116, 139, .22)'; ctx.fill();
        ctx.fillStyle = 'rgba(51, 65, 85, .75)'; ctx.font = `${Math.max(9, Math.min(14, hh * s * 0.28))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('used', (x + w / 2) * s, (y + hh / 2) * s);
      }
      ctx.stroke();
    });
    ctx.restore();
  };
  // a click on a label of the first page: start there (the box under Printing is the control for keys and screen readers)
  canvas.addEventListener('click', (e) => {
    if (kept.pageNo !== 0 || !built) return;
    const k = +(canvas.dataset.css || 0), r = canvas.getBoundingClientRect();
    if (!k) return;
    const x = (e.clientX - r.left) / k - o.dx, y = (e.clientY - r.top) / k - o.dy;
    const i = L.labelBoxes(sheet()).findIndex(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh);
    if (i < 0) return;
    o.start = i; renderPrint(); update();
  });

  let raf = 0, typing = 0;
  const update = (typed = false) => {
    cancelAnimationFrame(raf); clearTimeout(typing);
    const run = () => { raf = requestAnimationFrame(() => { void rebuild(); }); };
    if (typed) typing = window.setTimeout(run, 160); else run();
  };
  const rebuild = async () => {
    if (!alive) return;
    const my = ++buildSeq;
    done.replaceChildren();
    const s = sheet(), problems = kept.sheetId === 'custom' ? L.sheetProblems(s) : [];
    let notes: string[] = [];
    try {
      if (problems.length) throw new Error(problems.join(' '));
      const got = L.labelsOf(c, s, o.start, o.code);
      notes = got.notes;
      if (o.code !== 'none') {
        const texts = new Set(got.items.map((i) => i.code || '').filter(Boolean));
        if (texts.size) {
          info.textContent = codeCache.size ? info.textContent : 'Making the codes…';
          await makeCodes(o.code, texts, () => alive && my === buildSeq);
          if (!alive || my !== buildSeq) return;
        }
      }
      built = L.build({ ...o, sheet: s }, got.items, codeCache); err = '';
    } catch (e) { if (!alive || my !== buildSeq) return; built = null; err = errMsg(e); }
    const b = built;
    said.replaceChildren(...(err ? [note(err, 'warn')] : [...notes, ...(b?.notes || [])].map((n) => note(n, 'info'))));
    saves.forEach((x) => { (x as HTMLButtonElement).disabled = !b?.pages.length; });
    const P = L.PAGES[s.page];
    info.textContent = b?.pages.length ? `${plural(b.labels, 'label')} on ${plural(b.pages.length, 'page')} · ${P.name} · ${kept.sheetId !== 'custom' ? L.mainCode(s) : 'your own sheet'}` : '';
    root.dataset.pages = String(b?.pages.length || 0); root.dataset.labels = String(b?.labels || 0);
    bump(root, 'built');
    draw();
  };

  // ---------------------------------------------------------------- the tab
  const sheetCard = card('The sheet', sheetBox), contentCard = card('On the labels', contentBox), codeCard = card('QR code or barcode', codeBox),
    textCard = card('The text', textBox), printCard = card('Printing', printBox);
  sheetCard.classList.add('lb-a-sheet'); contentCard.classList.add('lb-a-content'); codeCard.classList.add('lb-a-code'); textCard.classList.add('lb-a-text'); printCard.classList.add('lb-a-print');
  const right = h('div', { class: 'lb-right' },
    card('Preview', h('div', { class: 'lb-bar' }, prev, pageLine, next, zoom), scroller, edges, info, said, done,
      note('Print at 100 % — in the print window choose “Actual size” (or scale 100 %), not “Fit to page” — and try a test page on plain paper first. Most printers leave the outer 3 – 5 mm of a sheet blank.', 'info'),
      actions(...saves)));
  root.append(h('div', { class: 'lb-layout' }, sheetCard, contentCard, right, codeCard, textCard, printCard));
  renderSheet(); renderContent(); renderCode(); renderText(); renderPrint();
  let seen = '';
  const resized = () => {
    const k = `${scroller.clientWidth}x${window.innerHeight}`;
    if (k === seen) return;
    seen = k; if (kept.zoom === 'page' && built) draw();
  };
  const ro = new ResizeObserver(resized);
  ro.observe(scroller);
  window.addEventListener('resize', resized);
  update();
  onLeave('labels', () => { alive = false; ro.disconnect(); window.removeEventListener('resize', resized); cancelAnimationFrame(raf); clearTimeout(typing); codeCache.clear(); });
};
