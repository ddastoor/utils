// DIGIPIN & Plus Codes (potentials #31): a DIGIPIN (India Post's 10-character digital address), a Plus Code (Google's Open
// Location Code — whole, or short beside a town), coordinates or a map link in, or your location → the place's DIGIPIN, its Plus
// Code (and the short form beside the nearest town), its coordinates, links that open it in a map, a QR code; several lines → a
// table and a CSV file. The codes are geo.wasm's (wasm/geo: India Post's DIGIPIN ported to C, Google's Open Location Code in C),
// the towns GeoNames' (fetched when a short code needs one). Nothing typed, and not your location, leaves the device. PC and phones.
import { h, card, stack, note, button, textarea, clear, copy, errMsg, select, downloadBlob, toast, type Mount } from '../ui';
import { geo as geoEngine, type Geo } from '../wasm/geo';
import { onLeave } from '../lifecycle';
import { isMobile, isAndroid } from '../platform';
import {
  readInput, resolveInput, rowOf, loadPlaces, shortForm, cellSize, sizeText, fromYou, coordText, dmsText, mapLinks, geoUri, plusLink, qrText,
  QR_HOLDS, summary, rowsCsv, rowsTsv, linesOf, ROW_HEAD, MAX_LINES, fmtLen, type Spot, type Places, type Row, type QrHolds,
} from '../lib/digipin';
import { toDecimal } from '../lib/coords';
import { qrSvg, svgToPng } from '../lib/qrdraw';
import './digipin.css';

// kept while the page is open (another tab and back): what was typed, what the QR code holds. Your location is not kept.
let kept = '';
let holds: QrHolds = 'link';

const EXAMPLES: Array<[string, string]> = [
  ['A DIGIPIN', '4T396F42L7'],
  ['A Plus Code', '7JWVJ675+HJ'],
  ['A short Plus Code', 'J675+HJ New Delhi'],
  ['Coordinates', '19.0760, 72.8777'],
  ['Degrees', '28° 36′ 50″ N, 77° 12′ 32″ E'],
  ['A Google Maps link', 'https://www.google.com/maps/place/Gateway+of+India/@18.9219,72.8320,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d18.9219841!4d72.8346543'],
];

interface Here { lat: number; lon: number; acc: number }

export const mount: Mount = (root) => {
  let geo: Geo | null = null, here: Here | null = null, placesP: Promise<Places> | null = null, places: Places | null = null;
  let seq = 0, timer = 0, gone = false, fromLocation = '';
  const fromHash = new URLSearchParams(location.hash.split('?')[1] ?? '').get('q');
  if (fromHash) kept = fromHash;

  const box = textarea({ rows: 2, placeholder: 'A DIGIPIN, a Plus Code, coordinates or a map link — one a line for several' });
  box.classList.add('dgp-box');
  box.setAttribute('aria-label', 'A DIGIPIN, a Plus Code, coordinates or a map link');
  box.setAttribute('maxlength', '100000');
  box.spellcheck = false; box.autocapitalize = 'off'; box.setAttribute('autocomplete', 'off');
  box.value = kept;
  const status = h('div', { class: 'field-hint dp-status', 'aria-live': 'polite' });
  const out = h('div', { class: 'stack dp-out' });
  const getPlaces = () => (placesP ||= loadPlaces().then((p) => (places = p)).catch((e) => { placesP = null; throw e; }));
  const loadGeo = async () => (geo ||= await geoEngine());
  onLeave('digipin-here', () => { here = null; gone = true; });

  const locBtn = button('Use my location', () => locate(), { icon: 'LocateFixed' });
  const examples = h('div', { class: 'dp-examples', role: 'group', 'aria-label': 'Examples to try' },
    h('span', { class: 'field-hint' }, 'Try:'),
    ...EXAMPLES.map(([what, v]) => h('button', { type: 'button', class: 'chip chip-btn', title: v, onclick: () => { box.value = v; run(); box.focus(); } }, what)));

  // ------------------------------------------------------------------ your location
  async function locate() {
    if (!('geolocation' in navigator)) { status.textContent = 'This browser cannot give your location.'; return; }
    locBtn.setAttribute('disabled', ''); status.textContent = 'Finding where you are…';
    try { await loadGeo(); } catch (e) { locBtn.removeAttribute('disabled'); status.textContent = `The codes could not be fetched: ${errMsg(e)}.`; return; }
    navigator.geolocation.getCurrentPosition((p) => {
      if (gone) return;
      locBtn.removeAttribute('disabled');
      here = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy };
      // a short code waiting for a place is made whole from here; anything else gives way to your location
      const cur = linesOf(box.value).list;
      const inp = cur.length === 1 && geo ? readInput(cur[0], geo) : null;
      if (!(inp && inp.kind === 'plus' && inp.short && !inp.locality)) { box.value = coordText(here.lat, here.lon); fromLocation = box.value; }
      run();
    }, (e) => {
      if (gone) return;
      locBtn.removeAttribute('disabled');
      status.textContent = e.code === 1
        ? `Your location is blocked for this site. ${isMobile && /iPhone|iPad/.test(navigator.userAgent) ? 'On an iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using; then tap the “aA” in the address bar → Website Settings → Location → Allow.' : 'Allow it in the browser’s site settings (the icon left of the address) → Location → Allow, then try again.'}`
        : e.code === 3 ? 'The device took too long to find where it is — try again, outdoors or by a window, with Location on.'
          : 'The device could not tell where it is — with Location turned on, outdoors or by a window, it can.';
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  // ------------------------------------------------------------------ reading
  async function run() {
    kept = box.value;
    const my = ++seq;
    const { list, more } = linesOf(box.value);
    if (!list.length) { clear(out); out.dataset.for = box.value; status.textContent = ''; return; }
    if (!geo) {
      status.textContent = 'Getting the codes ready…';
      try { await loadGeo(); } catch (e) { if (my === seq && !gone) status.textContent = `The codes could not be fetched: ${errMsg(e)}. Type again to try once more.`; return; }
      if (my !== seq || gone) return;
    }
    status.textContent = '';
    if (list.length === 1) await showOne(list[0], my);
    else await showMany(list, more, my);
    if (my === seq) out.dataset.for = box.value; // what the answer is for (the tests wait on it)
  }
  box.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(run, 150); });

  const copyBtn = (v: string, what: string) => { const b = button('Copy', () => copy(v), { small: true, variant: 'ghost', icon: 'Copy' }); b.setAttribute('aria-label', `Copy ${what}`); return b; };

  async function showOne(line: string, my: number) {
    const g = geo!;
    const inp = readInput(line, g);
    if (!inp) { clear(out); return; }
    if (inp.kind === 'problem') { clear(out).append(h('section', { class: 'card dp-place', 'data-problem': '' }, note(inp.message, 'warn'))); return; }
    const s = await resolveInput(inp, g, here, getPlaces);
    if (my !== seq || gone) return;
    if ('problem' in s) { clear(out).append(h('section', { class: 'card dp-place', 'data-problem': '' }, note(s.problem, 'warn'))); return; }
    clear(out).append(placeCard(s, line));
  }

  function placeCard(s: Spot, line: string): HTMLElement {
    const g = geo!;
    const notes = [...s.notes];
    if (here && line === fromLocation) notes.unshift(`Your location, as the device measured it: within about ${fmtLen(here.acc)}.${here.acc > 50 ? ' A DIGIPIN’s square is 4 m across — the code may be of a place nearby; outdoors, with the phone’s GPS, the position is better.' : ''}`);

    // ---- DIGIPIN
    const dp = h('div', { class: 'dp-code', 'data-kind': 'digipin' }, h('div', { class: 'dp-label' }, 'DIGIPIN'));
    if (s.digipin) {
      const cell = g.digipinCell(s.digipin)!;
      dp.append(h('div', { class: 'dp-value' }, h('span', { class: 'dp-big mono', 'data-value': s.digipin }, s.digipin), copyBtn(s.digipin, 'the DIGIPIN')),
        h('div', { class: 'dp-sub' }, `India Post’s digital address · a square of about ${sizeText(cellSize(g, cell))}`));
    } else {
      dp.append(h('div', { class: 'dgp-none' }, 'None here: India Post’s grid covers 2.5° – 38.5° N and 63.5° – 99.5° E — India and its seas.'));
    }
    // ---- Plus Code
    const pc = g.plusCell(s.plus)!;
    const short = h('div', { class: 'dp-alt dp-short' });
    const pl = h('div', { class: 'dp-code', 'data-kind': 'plus' }, h('div', { class: 'dp-label' }, 'Plus Code'),
      h('div', { class: 'dp-value' }, h('span', { class: 'dp-big mono', 'data-value': s.plus }, s.plus), copyBtn(s.plus, 'the Plus Code')),
      h('div', { class: 'dp-sub' }, `Google’s open location code · ${pc.digits < 8 ? 'an area' : 'a cell'} of about ${sizeText(cellSize(g, pc))}`), short);
    if (pc.digits >= 10 && pc.digits < 15 && !s.plus.includes('0')) {
      const more = g.plus(s.lat, s.lon, pc.digits + 1), mc = g.plusCell(more)!;
      pl.append(h('div', { class: 'dp-alt' }, h('span', { class: 'dp-alt-label' }, 'More exact:'), h('span', { class: 'mono', 'data-more': more }, more), ` (about ${sizeText(cellSize(g, mc))})`, copyBtn(more, 'the more exact Plus Code')));
    }
    // the short form beside the nearest town comes with the towns (fetched once a visit)
    let shortText: string | null = null;
    if (pc.digits >= 10 && !s.plus.includes('0')) {
      short.append(h('span', { class: 'field-hint' }, 'Finding the nearest town for a short code…'));
      getPlaces().then((P) => {
        if (gone) return;
        const f = shortForm(g, P, s.plus, s.town);
        clear(short);
        if (f) { shortText = f.text; short.append(h('span', { class: 'dp-alt-label' }, 'Short:'), h('span', { class: 'mono', 'data-short': f.text }, f.text), copyBtn(f.text, 'the short Plus Code')); }
        else short.append(h('span', { class: 'field-hint', 'data-short': '' }, 'No town of the list within 30 km: use the whole code.'));
      }).catch((e) => { clear(short).append(h('span', { class: 'field-hint' }, `The towns could not be fetched for a short code (${errMsg(e)}).`)); });
    } else short.remove();
    // ---- coordinates
    const co = h('div', { class: 'dp-code', 'data-kind': 'coords' }, h('div', { class: 'dp-label' }, 'Latitude, longitude'),
      h('div', { class: 'dp-value' }, h('span', { class: 'dp-big mono', 'data-value': coordText(s.lat, s.lon) }, coordText(s.lat, s.lon)), copyBtn(coordText(s.lat, s.lon), 'the coordinates')),
      h('div', { class: 'dp-sub' }, dmsText(s.lat, s.lon)));

    // ---- links, the QR code, copy and share
    const label = s.digipin ?? s.plus;
    const links = h('div', { class: 'dp-links' }, h('span', { class: 'dp-alt-label' }, 'Open it in:'),
      ...mapLinks(s.lat, s.lon, label).map(([name, href]) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'dp-link' }, name)),
      isAndroid ? h('a', { href: geoUri(s.lat, s.lon), class: 'dp-link' }, 'A map app') : null,
      h('a', { href: plusLink(s.plus), target: '_blank', rel: 'noopener noreferrer', class: 'dp-link' }, 'plus.codes'));
    const qrImg = h('img', { class: 'dp-qr-img', alt: '', width: 200, height: 200 }) as HTMLImageElement;
    const qrWhat = h('div', { class: 'field-hint dp-qr-what' });
    let svg = '';
    const drawQr = async () => {
      const text = qrText(holds, { lat: s.lat, lon: s.lon, plus: s.plus, digipin: s.digipin });
      qrWhat.textContent = text;
      try { svg = await qrSvg(text, 'M'); if (gone) return; qrImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); qrImg.alt = `QR code of ${text}`; qrImg.dataset.text = text; }
      catch (e) { qrWhat.textContent = `The QR code could not be made: ${errMsg(e)}`; }
    };
    const choices = QR_HOLDS.filter(([k]) => k !== 'digipin' || s.digipin);
    if (!choices.some(([k]) => k === holds)) holds = 'link';
    const holdsSel = select(choices, holds, (v) => { holds = v; drawQr(); }, 'What the QR code holds');
    const saveQr = button('Save QR (PNG)', async () => {
      if (!svg) return;
      const name = s.digipin && holds === 'digipin' ? `digipin-${s.digipin}` : holds === 'plus' ? `plus-code-${s.plus.replace('+', '-')}` : `place-${toDecimal(s.lat)}-${toDecimal(s.lon)}`;
      downloadBlob(await svgToPng(svg, 1024), `${name}-qr.png`);
    }, { icon: 'Download', small: true });
    drawQr();

    const all = () => summary({ lat: s.lat, lon: s.lon, digipin: s.digipin, plus: s.plus, short: shortText });
    const tools = h('div', { class: 'row dp-tools' },
      button('Copy all', () => copy(all()), { icon: 'ClipboardCopy' }),
      'share' in navigator && isMobile ? button('Share', async () => { try { await navigator.share({ title: label, text: all() }); } catch (e: any) { if (e?.name !== 'AbortError') toast(errMsg(e), 'err'); } }, { icon: 'Share2' }) : null,
      button('Copy a link to this place', () => copy(`${location.origin}${location.pathname}#/digipin?q=${encodeURIComponent(s.digipin ?? s.plus)}`), { icon: 'Link', variant: 'ghost' }));

    // ---- how the DIGIPIN narrows it down
    let levels: HTMLElement | null = null;
    if (s.digipin) {
      const cell = g.digipinCell(s.digipin)!;
      levels = h('details', { class: 'dp-levels' }, h('summary', null, 'How the DIGIPIN narrows it down'),
        h('p', { class: 'muted' }, 'India Post’s grid splits its box into 4 × 4 squares, and each square again into 4 × 4, ten times over: each character names one square of the one before.'),
        h('table', { class: 'dp-table' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Characters'), h('th', { scope: 'col' }, 'The square they name'))),
          h('tbody', null, ...cell.levels.map((lv, i) => h('tr', null, h('td', { class: 'mono' }, s.digipin!.slice(0, i + 1)), h('td', null, `about ${sizeText(cellSize(g, lv))}`))))));
    }

    return h('section', { class: 'card dp-place', 'data-kind': s.kind },
      h('h3', { class: 'card-title' }, 'The place'),
      h('p', { class: 'dp-read' }, s.read),
      ...notes.map((n) => note(n, 'info')),
      h('div', { class: 'dp-codes' }, dp, pl, co),
      here ? h('p', { class: 'dp-from' }, fromYou(g, here, s.lat, s.lon)) : null,
      links,
      h('div', { class: 'dp-qr' }, qrImg, h('div', { class: 'stack dp-qr-side' }, holdsSel, qrWhat, saveQr)),
      tools, levels);
  }

  async function showMany(list: string[], more: number, my: number) {
    const g = geo!;
    status.textContent = `Reading ${list.length} lines…`;
    const rows: Row[] = [];
    for (const line of list) { rows.push(await rowOf(line, g, here, getPlaces)); if (my !== seq || gone) return; }
    const ok = rows.filter((r) => r.lat != null).length;
    status.textContent = `${list.length} lines · ${ok} read${list.length - ok ? ` · ${list.length - ok} could not be` : ''}${more ? ` · only the first ${MAX_LINES} lines are read (${more} more)` : ''}`;
    const table = h('table', { class: 'dp-table dp-rows' },
      h('thead', null, h('tr', null, ...ROW_HEAD.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', null, ...rows.map((r) => h('tr', r.lat == null ? { 'data-problem': '' } : null,
        h('td', { class: 'mono' }, r.input), h('td', null, r.read), h('td', { class: 'mono' }, r.lat == null ? '' : toDecimal(r.lat)), h('td', { class: 'mono' }, r.lon == null ? '' : toDecimal(r.lon)),
        h('td', { class: 'mono' }, r.digipin), h('td', { class: 'mono' }, r.plus), h('td', { class: 'dp-note' }, r.note)))));
    clear(out).append(h('section', { class: 'card dp-many' },
      h('h3', { class: 'card-title' }, `${rows.length} places`),
      h('div', { class: 'dp-scroll', tabindex: 0, role: 'region', 'aria-label': 'The places, one a line' }, table),
      h('div', { class: 'row' },
        button('Download CSV', () => downloadBlob(new Blob([rowsCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'digipin-plus-codes.csv'), { icon: 'Download', variant: 'primary' }),
        button('Copy as a table', () => copy(rowsTsv(rows)), { icon: 'ClipboardCopy' }))));
  }

  root.append(stack(
    card('A place',
      h('p', { class: 'muted' }, 'Type or paste a DIGIPIN (India Post’s 10-character digital address), a Plus Code (Google’s, whole or short with a town), coordinates or a map link — or use your location — to get the others, a link to open it in a map and a QR code. Several lines give a table.'),
      box, h('div', { class: 'row dp-row' }, locBtn), status, examples),
    out,
    h('p', { class: 'field-hint dp-sources' }, 'DIGIPIN: India Post’s grid (github.com/INDIAPOST-gov/digipin, Apache-2.0) and Plus Codes: Google’s Open Location Code (Apache-2.0), both worked out on this device. Towns for short codes: GeoNames (geonames.org, CC BY 4.0). Nothing you type, and not your location, leaves the device — a map opens the place only when you click its link.'),
  ));
  if (box.value.trim()) run();
};
