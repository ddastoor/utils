// What the DIGIPIN & Plus Codes tab reads and how it names a place (potentials #31). No DOM. The codes are geo.wasm's
// (src/wasm/geo.ts): India Post's DIGIPIN, ported to C, and Google's Open Location Code in C; the towns GeoNames'
// (src/lib/plusplaces.json, scripts/make-plus-places.py — fetched the first time a short Plus Code needs one).
import { splitPair, parseCoord, toDecimal, toDMS, compassPoint } from './coords';
import type { Geo } from '../wasm/geo';

export const DIGIPIN_CHARS = '23456789CJKLMPFT';
export const PLUS_CHARS = '23456789CFGHJMPQRVWX';
/** India Post's grid: every point inside it has a DIGIPIN (India and its seas — and the neighbours' land the box takes in) */
export const DP_BOX = { south: 2.5, north: 38.5, west: 63.5, east: 99.5 };
export const MAX_LINES = 1000;

export type Input =
  | { kind: 'digipin'; code: string; notes: string[] }
  | { kind: 'plus'; code: string; short: boolean; locality: string; notes: string[] }
  | { kind: 'coords'; lat: number; lon: number; notes: string[] }
  | { kind: 'problem'; message: string };

const EXAMPLE_TEXT = 'type a DIGIPIN (4T396F42L7), a Plus Code (7JWVJ675+HJ, or J675+HJ New Delhi), coordinates (28.6139, 77.2090) or paste a map link';
const LINK = /^(?:https?:\/\/|www\.|geo:|maps\.|plus\.codes\/|(?:[a-z0-9-]+\.)*(?:google\.[a-z.]+|goo\.gl|openstreetmap\.org|osm\.org|apple\.com|bing\.com|waze\.com|what3words\.com)\/)/i;
const SHORT_LINK = /^(?:https?:\/\/)?(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|bit\.ly|tinyurl\.com|t\.co|maps\.apple\/p)\//i;
// a Plus Code in a text: digits and letters around a "+" (checked by the engine); full-width forms read as plain ones
const PLUS_TOKEN = /(^|[\s,;:(])([0-9A-Za-z０-９Ａ-Ｚａ-ｚ]{1,10}[+＋][0-9A-Za-z０-９Ａ-Ｚａ-ｚ]{0,10})(?=$|[\s,;:).])/;
const SEPARATORS = /[\s\-‐-―.·_/]+/g;

/** What a line is: a DIGIPIN, a Plus Code (full, or short with the town after it), coordinates, a map link — or why it is none. */
export function readInput(raw: string, geo: Geo): Input | null {
  const t = String(raw ?? '').replace(/[​-‍⁠﻿]/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (SHORT_LINK.test(t)) return { kind: 'problem', message: 'This is a short link: it shows its place only when it is opened, and this tab sends nothing anywhere. Open it, then paste the long address from the browser’s address bar here (or the coordinates the map shows).' };
  if (/what3words\.com|^\/\/\/\p{L}+\.\p{L}+\.\p{L}+$/iu.test(t)) return { kind: 'problem', message: 'what3words addresses are one company’s own system: its list of words is not open, so this tab cannot read them. Paste coordinates or a map link instead.' };
  if (LINK.test(t) && !/\s/.test(t)) return readLink(t, geo);
  return readText(t, geo, []);
}

function readText(t: string, geo: Geo, notes: string[]): Input {
  // ---- a Plus Code
  const m = PLUS_TOKEN.exec(t);
  if (m) {
    const code = m[2].normalize('NFKC').toUpperCase();
    const k = geo.plusKind(code);
    if (k.valid) {
      const at = m.index + m[1].length;
      const locality = (t.slice(0, at) + ' ' + t.slice(at + m[2].length))
        .replace(/\b(?:plus\s*codes?|pluscodes?|open\s+location\s+code|olc)\b\s*[:=#-]?/gi, ' ')
        .replace(/\s+/g, ' ').replace(/^[\s,;:\-–—]+|[\s,;:\-–—.]+$/g, '').trim();
      const n = [...notes];
      if (code.includes('0')) n.push('A padded code (its 0s stand for digits left out) names a large area, not a spot.');
      return { kind: 'plus', code, short: k.short, locality: k.short ? locality : '', notes: n };
    }
    if (/^[0-9A-Z]{2,9}\+[0-9A-Z]{0,9}$/.test(code)) return { kind: 'problem', message: `“${code}” is not a Plus Code. A Plus Code uses 2 – 9 and C F G H J M P Q R V W X; a whole one has 8 of them before its “+” and 2 or more after (7JWVJ675+HJ), a short one 4 or 6 before it and a town after it (J675+HJ New Delhi).` };
  }
  // ---- a DIGIPIN, exactly
  const s = t.replace(/^(?:digi\s*-?\s*pin)\b\s*(?:code|no\.?|number)?\s*[:#=-]?\s*/i, '');
  const u = s.normalize('NFKC').replace(SEPARATORS, '').toUpperCase();
  if (/^[23456789CJKLMPFT]{10}$/.test(u)) {
    const n = [...notes];
    if (/^[0-9a-z]{3}-[0-9a-z]{3}-[0-9a-z]{4}$/i.test(s)) n.push('This is the older way of writing a DIGIPIN (XXX-XXX-XXXX): India Post now writes it as one run of its 10 characters — ' + u + '.');
    else if (s.normalize('NFKC').toUpperCase() !== u) n.push('India Post writes a DIGIPIN as one run of its 10 characters, without spaces or hyphens — ' + u + '.');
    return { kind: 'digipin', code: u, notes: n };
  }
  // ---- coordinates
  const c = t.replace(/\b(?:lat(?:itude)?|lon(?:gitude)?|lng|long)\b\.?\s*[:=]?\s*/gi, ' ').replace(/^@/, '').replace(/\s+/g, ' ').trim();
  const pair = splitPair(c);
  if (pair) {
    try { return { kind: 'coords', lat: parseCoord(pair[0], 'lat'), lon: parseCoord(pair[1], 'lon'), notes }; }
    catch (e: any) { return { kind: 'problem', message: e?.message || String(e) }; }
  }
  const two = /^([+-−]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-−]?\d+(?:\.\d+)?)$/.exec(c);
  if (two) {
    const a = Number(two[1].replace('−', '-')), b = Number(two[2].replace('−', '-'));
    if (Math.abs(a) > 90 && Math.abs(a) <= 180 && Math.abs(b) <= 90) return { kind: 'problem', message: `${two[1]} is no latitude (they go from −90 to 90). If the longitude came first, as GeoJSON writes it, swap them: ${two[2]}, ${two[1]}.` };
    return { kind: 'problem', message: `${two[1]}, ${two[2]} are not a latitude and a longitude (latitudes go from −90 to 90, longitudes from −180 to 180).` };
  }
  // ---- something like a DIGIPIN that is not one
  // (two digits at least, most of it DIGIPIN's own characters, at most three groups: not a word or two)
  if (/^[0-9A-Z]{8,12}$/.test(u) && /\d.*\d/.test(u) && [...u].filter((ch) => DIGIPIN_CHARS.includes(ch)).length >= u.length * 0.6 && s.trim().split(/\s+/).length <= 3) {
    const bad = [...new Set([...u].filter((ch) => !DIGIPIN_CHARS.includes(ch)))];
    if (bad.length) return { kind: 'problem', message: `${bad.map((ch) => `“${ch}”`).join(', ')} ${bad.length > 1 ? 'are' : 'is'} not ${bad.length > 1 ? 'DIGIPIN characters' : 'a DIGIPIN character'}: a DIGIPIN uses 2 to 9 and C, J, K, L, M, P, F, T — no 0, 1, O or I.` };
    return { kind: 'problem', message: `A DIGIPIN has 10 characters; this has ${u.length}.` };
  }
  return { kind: 'problem', message: `Cannot read “${t.length > 60 ? t.slice(0, 60) + '…' : t}” — ${EXAMPLE_TEXT}.` };
}

const decode = (s: string) => { let x = s; for (let i = 0; i < 2; i++) { try { const y = decodeURIComponent(x); if (y === x) break; x = y; } catch { break; } } return x; };

/** A map link: the place's own point (Google's !3d…!4d…, a query, a marker, geo:), else the map's centre; a Plus Code in it. */
function readLink(t: string, geo: Geo): Input {
  const u = decode(t.replace(/&amp;/g, '&'));
  const fromLink = (lat: string, lon: string, note: string): Input => {
    try { return { kind: 'coords', lat: parseCoord(lat, 'lat'), lon: parseCoord(lon, 'lon'), notes: [note] }; }
    catch (e: any) { return { kind: 'problem', message: `The link’s coordinates cannot be used: ${e?.message || e}` }; }
  };
  // Google: the place's own point
  let m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(u);
  if (m) return fromLink(m[1], m[2], 'From the link: the place it shows.');
  // a geo: URI (RFC 5870); its ?q= is the point a map app shows
  m = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(u);
  const q = /[?&]q=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(u);
  if (m) return q && (Number(m[1]) === 0 && Number(m[2]) === 0) ? fromLink(q[1], q[2], 'From the geo: link.') : fromLink(m[1], m[2], 'From the geo: link.');
  // OpenStreetMap's marker
  const mlat = /[?&#]mlat=(-?\d+(?:\.\d+)?)/.exec(u), mlon = /[?&#]mlon=(-?\d+(?:\.\d+)?)/.exec(u);
  if (mlat && mlon) return fromLink(mlat[1], mlon[1], 'From the link: its marker.');
  // query parameters, then the path's parts (/maps/place/…/, /maps/search/…/, plus.codes/…), that name a point or a code
  const tidy = (v: string) => v.replace(/^loc:/i, '').replace(/\+(?=\p{Lu}\p{Ll})/gu, ' ').replace(/\s+/g, ' ').trim();
  const pieces = [...[...u.matchAll(/[?&#;](?:q|query|ll|sll|center|destination|daddr|cp|where1|latlng|point|loc|coordinates)=([^&#;]*)/gi)].map((p) => p[1]),
    ...u.replace(/^[a-z]+:\/\/[^/]+/i, '').split(/[/?#&]/).filter((x) => x && !/^(?:maps|place|search|dir|data=|@|[a-z_]+=)/i.test(x))];
  for (const raw of pieces) {
    const v = tidy(raw);
    const xy = /^(-?\d+(?:\.\d+)?)\s*[,~ +]\s*(-?\d+(?:\.\d+)?)$/.exec(v);
    if (xy) return fromLink(xy[1], xy[2], 'From the link.');
    if (!v || v.length > 120) continue;
    const r = readText(v, geo, ['From the link.']);
    if (r.kind !== 'problem') return r;
  }
  // the map's centre only
  m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(u);
  if (m) return fromLink(m[1], m[2], 'From the link: the middle of the map it shows — the link names no point of its own, so the place you meant may be elsewhere on that map.');
  m = /#map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/.exec(u);
  if (m) return fromLink(m[1], m[2], 'From the link: the middle of the map it shows.');
  return { kind: 'problem', message: 'This link names no place this tab can read. Paste the address of a map showing a place (Google Maps, OpenStreetMap, Apple Maps, a geo: link), or the coordinates the map shows.' };
}

// ------------------------------------------------------------------------------------------------ towns
export interface Town { name: string; lat: number; lon: number; cc: string; pop: number }
export interface Places { towns: Town[]; countries: Record<string, string>; names: Map<string, number[]>; countryOf: Map<string, string>; source: string }
interface PlacesFile { source: string; countries: Record<string, string>; countryAliases: Record<string, string>; places: string }

const TRANSLIT: Record<string, string> = { 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i', 'ħ': 'h', 'ŧ': 't', 'ŋ': 'ng' };
/** a name as it is looked up: lower case, accents and apostrophes off, every other sign a space */
export const fold = (s: string) => Array.from(String(s).toLowerCase(), (c) => TRANSLIT[c] ?? c).join('').normalize('NFKD').replace(/\p{M}/gu, '')
  .replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function parsePlaces(d: PlacesFile): Places {
  const towns: Town[] = [], names = new Map<string, number[]>();
  for (const line of d.places.split('\n')) {
    const [name, la, lo, cc, k, al] = line.split('|');
    const i = towns.length;
    towns.push({ name, lat: Number(la), lon: Number(lo), cc, pop: Number(k) * 1000 });
    for (const n of [name, ...(al ? al.split(',') : [])]) {
      const f = fold(n);
      if (!f) continue;
      const a = names.get(f);
      if (!a) names.set(f, [i]); else if (a[a.length - 1] !== i) a.push(i);
    }
  }
  const countryOf = new Map<string, string>();
  for (const [cc, n] of Object.entries(d.countries)) countryOf.set(fold(n), cc);
  for (const [cc, a] of Object.entries(d.countryAliases ?? {})) for (const x of a.split(',')) countryOf.set(fold(x), cc);
  return { towns, countries: d.countries, names, countryOf, source: d.source };
}
let placesP: Promise<Places> | null = null;
/** the towns, fetched once a visit (626 KB) */
export const loadPlaces = () => (placesP ||= import('./plusplaces.json').then((m) => parsePlaces((m as any).default)).catch((e) => { placesP = null; throw e; }));

export interface Found { town: Town; others: number }
/** The town a text names ("New Delhi", "Connaught Place, New Delhi, Delhi", "Paris France"): the first part that names one, the
 *  country where one is named, the largest of that name. */
export function findPlace(P: Places, text: string): Found | null {
  let cc: string | null = null;
  const parts: string[][] = [];
  for (const part of String(text).split(/[,;\n]+/).map(fold).filter(Boolean)) {
    const whole = P.countryOf.get(part);
    if (whole) { cc ??= whole; continue; }
    let words = part.split(' ');
    for (let k = Math.min(4, words.length - 1); k >= 1; k--) { // a country at the end of a part: "paris france"
      const c = P.countryOf.get(words.slice(-k).join(' '));
      if (c) { cc ??= c; words = words.slice(0, -k); break; }
    }
    parts.push(words);
  }
  for (const words of parts) {
    for (let len = Math.min(words.length, 6); len >= 1; len--) {
      for (let st = 0; st + len <= words.length; st++) {
        const hits = P.names.get(words.slice(st, st + len).join(' '));
        if (!hits) continue;
        const pick = cc ? hits.filter((i) => P.towns[i].cc === cc) : hits;
        const list = pick.length ? pick : hits;
        return { town: P.towns[list[0]], others: list.length - 1 };
      }
    }
  }
  return null;
}

/** The town a short code is named after: among the towns within `within` degrees of latitude and of longitude (Google's rule
 *  for a short code: 0.3 of the cell its removed digits name — 0.3° for four), the one the point lies deepest in — a town is
 *  taken to reach as far as its people would fill at 10,000 a square kilometre (Delhi 19 km, Chennai 12 km, Gurugram 5 km, a
 *  village of 1,000 0.5 km), and the point lies in it at its distance ÷ that reach —; where it lies in none, the nearest. So a
 *  point in a city is named after the city, not after a village GeoNames lists inside it, and a satellite town after itself. */
export function nearestTown(P: Places, lat: number, lon: number, within = 0.3): Town | null {
  let near: Town | null = null, nd = Infinity, deep: Town | null = null, dd = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  for (const t of P.towns) {
    const dy = t.lat - lat;
    if (dy >= within || dy <= -within) continue;
    let dx = t.lon - lon;
    if (dx > 180) dx -= 360; else if (dx < -180) dx += 360;
    if (dx >= within || dx <= -within) continue;
    const km = Math.hypot(dy, dx * k) * 111.2, depth = km / Math.max(0.5, Math.sqrt(t.pop / (Math.PI * 10000)));
    if (km < nd) { nd = km; near = t; }
    if (depth <= 1 && depth < dd) { dd = depth; deep = t; }
  }
  return deep ?? near;
}

export const townText = (P: Places, t: Town) => (t.cc === 'IN' ? t.name : `${t.name}, ${P.countries[t.cc] ?? t.cc}`);

/** A whole code made short beside the nearest town, as Google Maps writes it ("J675+HJ New Delhi"): four digits off, and the town
 *  within 0.3° — so that the town gives the same code back. Null where no town is near or the code cannot be shortened. */
export function shortForm(geo: Geo, P: Places, code: string, prefer?: Town | null): { short: string; town: Town; text: string } | null {
  if (!geo.plusKind(code).full || code.includes('0') || code.indexOf('+') !== 8 || code.length < 11) return null;
  const c = geo.plusCell(code);
  if (!c) return null;
  // the town a short code was typed beside, where it is near enough; else the town the point lies in
  const near = (t: Town) => Math.abs(t.lat - c.lat) < 0.3 && Math.abs(((t.lon - c.lon + 540) % 360) - 180) < 0.3;
  const town = prefer && near(prefer) ? prefer : nearestTown(P, c.lat, c.lon);
  if (!town) return null;
  const short = code.slice(4);
  if (geo.plusRecover(short, town.lat, town.lon) !== code) return null;
  return { short, town, text: `${short} ${townText(P, town)}` };
}

// ------------------------------------------------------------------------------------------------ sizes, words, links
/** a length in words: 4.4 mm, 12 cm, 3.8 m, 14 m, 3.9 km, 62 km, 1,001 km */
export function fmtLen(m: number): string {
  if (!(m >= 0)) return '—';
  if (m < 0.01) return `${(m * 1000).toFixed(1)} mm`;
  if (m < 1) return `${(m * 100).toFixed(m < 0.1 ? 1 : 0)} cm`;
  if (m < 10) return `${m.toFixed(1)} m`;
  if (m < 1000) return `${Math.round(m)} m`;
  if (m < 10000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000).toLocaleString('en-IN')} km`;
}
export interface Cell { south: number; north: number; west: number; east: number }
/** a cell's height (north to south) and width (west to east, along its middle) on the ground, in metres */
export function cellSize(geo: Geo, c: Cell): { h: number; w: number } {
  const midLat = (c.south + c.north) / 2, midLon = (c.west + c.east) / 2;
  return { h: geo.inverse(c.south, midLon, c.north, midLon).metres, w: geo.inverse(midLat, c.west, midLat, c.east).metres };
}
export const sizeText = (s: { h: number; w: number }) => `${fmtLen(s.h)} × ${fmtLen(s.w)}`;

const WIND: Record<string, string> = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
/** how far a place is from you, and which way */
export function fromYou(geo: Geo, here: { lat: number; lon: number }, lat: number, lon: number): string {
  const g = geo.inverse(here.lat, here.lon, lat, lon);
  if (g.metres < 0.5) return 'This is where you are.';
  const p = compassPoint(Math.round(g.bearing / 45) * 45);
  return `${fmtLen(g.metres)} from your location, to the ${WIND[p] ?? p}.`;
}

export const coordText = (lat: number, lon: number) => `${toDecimal(lat)}, ${toDecimal(lon)}`;
export const dmsText = (lat: number, lon: number) => `${toDMS(lat, 'lat')}, ${toDMS(lon, 'lon')}`;

/** Links that open the point in a map (the person clicks them; the page fetches nothing) */
export function mapLinks(lat: number, lon: number, label = ''): Array<[string, string]> {
  const la = toDecimal(lat), lo = toDecimal(lon);
  return [
    ['Google Maps', `https://www.google.com/maps/search/?api=1&query=${la}%2C${lo}`],
    ['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=18/${la}/${lo}`],
    ['Apple Maps', `https://maps.apple.com/?ll=${la},${lo}${label ? `&q=${encodeURIComponent(label)}` : ''}`],
  ];
}
export const geoUri = (lat: number, lon: number) => `geo:${toDecimal(lat)},${toDecimal(lon)}`;
export const plusLink = (code: string) => `https://plus.codes/${code}`;

export type QrHolds = 'link' | 'geo' | 'plus' | 'digipin';
export const QR_HOLDS: Array<[QrHolds, string]> = [['link', 'A map link (Google Maps)'], ['geo', 'A geo: link (map apps)'], ['plus', 'The Plus Code'], ['digipin', 'The DIGIPIN']];
export function qrText(holds: QrHolds, spot: { lat: number; lon: number; plus: string; digipin: string | null }): string {
  if (holds === 'geo') return geoUri(spot.lat, spot.lon);
  if (holds === 'plus') return spot.plus;
  if (holds === 'digipin' && spot.digipin) return spot.digipin;
  return mapLinks(spot.lat, spot.lon)[0][1];
}

/** What Copy all and Share give */
export function summary(o: { lat: number; lon: number; digipin: string | null; plus: string; short?: string | null }): string {
  return [
    o.digipin ? `DIGIPIN: ${o.digipin}` : null,
    `Plus Code: ${o.plus}${o.short ? ` (${o.short})` : ''}`,
    `Coordinates: ${coordText(o.lat, o.lon)} (${dmsText(o.lat, o.lon)})`,
    `Map: ${mapLinks(o.lat, o.lon)[0][1]}`,
  ].filter(Boolean).join('\n');
}

/** one line of several: the columns of the table and the CSV file */
export interface Row { input: string; read: string; lat: number | null; lon: number | null; digipin: string; plus: string; note: string }
const csvCell = (v: string) => (/[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const ROW_HEAD = ['Input', 'Read as', 'Latitude', 'Longitude', 'DIGIPIN', 'Plus Code', 'Note'];
const rowCells = (r: Row) => [r.input, r.read, r.lat == null ? '' : toDecimal(r.lat), r.lon == null ? '' : toDecimal(r.lon), r.digipin, r.plus, r.note];
export const rowsCsv = (rows: Row[]) => '﻿' + [ROW_HEAD, ...rows.map(rowCells)].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
export const rowsTsv = (rows: Row[]) => [ROW_HEAD, ...rows.map(rowCells)].map((r) => r.map((v) => v.replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');

/** the lines of the box (several → a table), blank ones left out */
export function linesOf(text: string): { list: string[]; more: number } {
  const all = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return { list: all.slice(0, MAX_LINES), more: Math.max(0, all.length - MAX_LINES) };
}

// ------------------------------------------------------------------------------------------------ a line → a place
export interface Spot {
  kind: 'digipin' | 'plus' | 'coords';
  lat: number; lon: number;
  /** how the line was read, in words */ read: string;
  notes: string[];
  /** the place's DIGIPIN (the one typed, for a DIGIPIN); null outside India Post's grid */ digipin: string | null;
  /** its Plus Code: the one typed (made whole), else the 10-digit code of the point */ plus: string;
  /** the town a short code was typed beside */ town?: Town;
}
export const inDigipinBox = (lat: number, lon: number) => lat >= DP_BOX.south && lat <= DP_BOX.north && lon >= DP_BOX.west && lon <= DP_BOX.east;

/** What a line names: a DIGIPIN or a Plus Code by the middle of its cell, a short Plus Code beside the town after it (or your
 *  location), coordinates as they are. `places` fetches the towns (only a short code with a town needs them). */
export async function resolveInput(inp: Exclude<Input, { kind: 'problem' }>, geo: Geo, here: { lat: number; lon: number } | null, places: () => Promise<Places>): Promise<Spot | { problem: string }> {
  if (inp.kind === 'digipin') {
    const c = geo.digipinCell(inp.code)!;
    return { kind: 'digipin', lat: c.lat, lon: c.lon, read: 'Read as a DIGIPIN: the middle of its square is shown.', notes: inp.notes, digipin: inp.code, plus: geo.plus(c.lat, c.lon, 10) };
  }
  if (inp.kind === 'plus') {
    const notes = [...inp.notes];
    let code = inp.code, read = 'Read as a Plus Code: the middle of its cell is shown.', town: Town | undefined;
    if (inp.short) {
      if (inp.locality) {
        let P: Places;
        try { P = await places(); } catch (e: any) { return { problem: `The list of towns could not be fetched (${e?.message || e}). Try again, use your location, or type the whole code.` }; }
        const f = findPlace(P, inp.locality);
        if (!f) return { problem: `“${inp.locality}” is not a town this tab knows (it has India’s places of 1,000 people and more and the world’s cities of 50,000 and more). Type a town near the place, use your location, or type the whole code.` };
        code = geo.plusRecover(inp.code, f.town.lat, f.town.lon) ?? inp.code;
        town = f.town;
        read = `Read as a short Plus Code beside ${townText(P, f.town)}: the whole code is ${code}.`;
        if (f.others) notes.push(`${f.others + 1} places are named ${f.town.name}; the largest was taken. If the code is of another, add its country, type a town nearby, or the whole code.`);
      } else if (here) {
        code = geo.plusRecover(inp.code, here.lat, here.lon) ?? inp.code;
        read = `Read as a short Plus Code near your location: the whole code is ${code}.`;
      } else return { problem: `${inp.code} is a short Plus Code: it names a place only beside a town. Type the town after it (${inp.code} New Delhi), or use your location.` };
    }
    const c = geo.plusCell(code)!;
    return { kind: 'plus', lat: c.lat, lon: c.lon, read, notes, digipin: geo.digipin(c.lat, c.lon), plus: code, town };
  }
  return { kind: 'coords', lat: inp.lat, lon: inp.lon, read: 'Read as coordinates.', notes: inp.notes, digipin: geo.digipin(inp.lat, inp.lon), plus: geo.plus(inp.lat, inp.lon, 10) };
}

/** one line of several, read and named: a row of the table */
export async function rowOf(line: string, geo: Geo, here: { lat: number; lon: number } | null, places: () => Promise<Places>): Promise<Row> {
  const inp = readInput(line, geo);
  if (!inp || inp.kind === 'problem') return { input: line, read: '—', lat: null, lon: null, digipin: '', plus: '', note: inp?.message ?? '' };
  const s = await resolveInput(inp, geo, here, places);
  if ('problem' in s) return { input: line, read: '—', lat: null, lon: null, digipin: '', plus: '', note: s.problem };
  const read = inp.kind === 'digipin' ? 'DIGIPIN' : inp.kind === 'plus' ? (inp.short ? 'Short Plus Code' : 'Plus Code') : 'Coordinates';
  return { input: line, read, lat: s.lat, lon: s.lon, digipin: s.digipin ?? '', plus: s.plus, note: s.digipin ? s.notes.join(' ') : ['Outside India Post’s grid: no DIGIPIN.', ...s.notes].join(' ') };
}
