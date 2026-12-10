// The Photo Organizer's reckoning (potentials #63; no DOM): each photo's date taken — from its own dates by how far they can be
// trusted, else from its name or the file's date —, the new names by a pattern (with the photos that belong together — a RAW
// and its JPEG, a Live Photo's video, a sidecar — renamed as one, and names that clash numbered), the shift that puts a
// camera's wrong clock right, the dates ExifTool writes for it (src/lib/photoorg-perl.ts) and the way back, the list as CSV.
// Dates are wall-clock times without a zone, as cameras write them; they are counted on a zone-less line (Date.UTC) so that a
// shift is calendar arithmetic, as ExifTool's is.
import type { DateOp, Tags } from './photoorg-perl';

/** A wall-clock time (no zone). */
export interface Wall { y: number; mo: number; d: number; h: number; mi: number; s: number; ms: number }
/** Its place on a zone-less line, in ms. */
export const keyOf = (w: Wall) => Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s, w.ms);
export function wallOf(key: number): Wall {
  const t = new Date(key);
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), s: t.getUTCSeconds(), ms: t.getUTCMilliseconds() };
}
const z2 = (v: number) => String(v).padStart(2, '0');
/** "2026:11:02 19:07:12" — ExifTool's form of a date. */
export const exifText = (w: Wall) => `${w.y}:${z2(w.mo)}:${z2(w.d)} ${z2(w.h)}:${z2(w.mi)}:${z2(w.s)}`;
/** "2026-11-02 19:07:12" — a spreadsheet's. */
export const isoText = (w: Wall) => `${w.y}-${z2(w.mo)}-${z2(w.d)} ${z2(w.h)}:${z2(w.mi)}:${z2(w.s)}`;

const valid = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) =>
  y >= 1826 && y <= 2199 && mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate() && h <= 23 && mi <= 59 && s <= 60;

/** A date as ExifTool prints one — "2026:11:02 19:07:12", with sub-seconds ".123" and a zone ("+05:30", "Z") where it has them,
 *  or "2026:11:02" alone (then midnight, `timed` false) — or as people write one ("2026-11-02T19:07:12"); null for the
 *  "0000:00:00 00:00:00" of a camera that had no clock, and what is no date. `offset`: the zone's minutes east of UTC. */
export function parseDate(v: unknown): { wall: Wall; offset?: number; timed: boolean } | null {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^(\d{4})[:\-./](\d{1,2})[:\-./](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?\b/);
  if (!m) return null;
  const [, Y, MO, D, H, MI, S, F, ZN] = m;
  const y = +Y, mo = +MO, d = +D, h = H ? +H : 0, mi = MI ? +MI : 0, s = S ? Math.min(59, +S) : 0;
  if (!valid(y, mo, d, h, mi, s)) return null;
  const ms = F ? Math.round(+`0.${F}` * 1000) % 1000 : 0;
  let offset: number | undefined;
  if (ZN) offset = ZN === 'Z' ? 0 : (ZN[0] === '-' ? -1 : 1) * (+ZN.slice(1, 3) * 60 + +ZN.slice(-2));
  return { wall: { y, mo, d, h, mi, s, ms }, offset, timed: H != null };
}
/** A zone written as "+05:30" (offset minutes east of UTC). */
export const zoneText = (min: number) => `${min < 0 ? '-' : '+'}${z2(Math.floor(Math.abs(min) / 60))}:${z2(Math.abs(min) % 60)}`;

/** The date in a file's name, as phones, cameras and computers write it: IMG_20261102_190712.jpg, PXL_20261102_190712345,
 *  Screenshot_20261102-190712_WhatsApp.png, VID-20261102-WA0012.mp4 (the day only), "WhatsApp Image 2026-11-02 at 19.07.12",
 *  "Screenshot 2026-11-03 at 10.12.44", "Screenshot from 2026-11-03 10-12-44", "2026-11-02 19.07.12.jpg"; the years 1990 – 2099. */
export function nameDate(name: string): { wall: Wall; timed: boolean } | null {
  const m = name.match(/(?:^|[^0-9])((?:19|20)\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:(?:[-_ T]|\s+at\s+)([01]\d|2[0-3])[-_.:]?([0-5]\d)(?:[-_.:]?([0-5]\d)(\d{3})?)?)?(?![0-9])/);
  if (!m) return null;
  const [, Y, MO, D, H, MI, S, F] = m;
  if (+Y < 1990 || !valid(+Y, +MO, +D)) return null;
  return { wall: { y: +Y, mo: +MO, d: +D, h: H ? +H : 0, mi: MI ? +MI : 0, s: S ? +S : 0, ms: F ? +F : 0 }, timed: H != null };
}

/** Where a photo's date came from, most trusted first. Only the first five are a date the photo carries inside it. */
export type Source = 'original' | 'digitized' | 'xmp' | 'video' | 'video-utc' | 'png' | 'name' | 'edited' | 'file';
export const INSIDE: Record<Source, boolean> = { original: true, digitized: true, xmp: true, video: true, 'video-utc': true, png: true, name: false, edited: false, file: false };
export const SOURCE_WORDS: Record<Source, string> = {
  original: 'taken (the camera’s date)', digitized: 'taken (the camera’s date of the picture)', xmp: 'taken (written by a photo program)',
  video: 'recorded (the video’s own date and time zone)', 'video-utc': 'recorded (the video’s date, in UTC — shown in this computer’s time zone)',
  png: 'made (the picture’s own date)', name: 'from the file’s name', edited: 'last edited (no date taken inside)', file: 'the file’s date (no date inside)',
};
export interface Taken { wall: Wall; src: Source; offset?: number; timed: boolean }

const pick = (tags: Tags, keys: string[]) => {
  for (const k of keys) { const v = tags[k]; if (v != null && v !== '') return { k, v: String(v) }; }
  return null;
};
const ofBase = (tags: Tags, base: string, groups: RegExp) => Object.keys(tags).filter((k) => k.endsWith(`:${base}`) && groups.test(k.slice(0, k.indexOf(':')))).map((k) => k);
const sub = (v: unknown) => (typeof v === 'string' || typeof v === 'number') && /^\d+$/.test(String(v).trim()) ? Math.round(+`0.${String(v).trim()}` * 1000) % 1000 : 0;
/** The local wall-clock time of a UTC instant, in this computer's time zone (the browser's). */
export function localWall(utcMs: number): Wall {
  const t = new Date(utcMs);
  return { y: t.getFullYear(), mo: t.getMonth() + 1, d: t.getDate(), h: t.getHours(), mi: t.getMinutes(), s: t.getSeconds(), ms: t.getMilliseconds() };
}
/** This computer's time zone's offset at a wall-clock time (minutes east of UTC). */
export const localOffset = (w: Wall) => -new Date(w.y, w.mo - 1, w.d, w.h, w.mi, w.s).getTimezoneOffset();

/** A photo's (or a video's) date taken — the most trusted date it has: the camera's DateTimeOriginal (with its sub-seconds and
 *  zone), the date it was digitized, a photo program's XMP date, a video's own date with its zone (Apple's Keys), a video's
 *  UTC date (QuickTime's rule) in this computer's zone — unless the file's name holds that very time, which shows the camera
 *  wrote it in local time —, a PNG's creation time; then, none being inside, the date in its name, its last edit, the file's
 *  date. */
export function dateTaken(tags: Tags, name: string, lastModified: number): Taken | null {
  const exif = /^(ExifIFD|IFD0|SubIFD\d*|IFD\d)$/;
  const try1 = (keys: string[], src: Source, subKey?: string[], offKey?: string[]): Taken | null => {
    for (const k of keys) {
      const p = parseDate(tags[k]);
      if (!p) continue;
      const wall = { ...p.wall };
      if (!wall.ms && subKey) { const s = pick(tags, subKey); if (s) wall.ms = sub(s.v); }
      let offset = p.offset;
      if (offset == null && offKey) { const o = pick(tags, offKey); const q = o && parseDate(`2000:01:01 00:00:00${o.v.trim()}`); if (q) offset = q.offset; }
      return { wall, src, offset, timed: p.timed };
    }
    return null;
  };
  const r = try1(ofBase(tags, 'DateTimeOriginal', exif), 'original', ['ExifIFD:SubSecTimeOriginal'], ['ExifIFD:OffsetTimeOriginal'])
    || try1(ofBase(tags, 'CreateDate', exif), 'digitized', ['ExifIFD:SubSecTimeDigitized'], ['ExifIFD:OffsetTimeDigitized'])
    || try1(['XMP-exif:DateTimeOriginal', 'XMP-photoshop:DateCreated', 'XMP-xmp:CreateDate', ...ofBase(tags, 'DateTimeOriginal', /^XMP/)], 'xmp')
    || try1(['Keys:CreationDate', 'UserData:DateTimeOriginal', 'ItemList:ContentCreateDate'], 'video');
  if (r) return r;
  // QuickTime's dates are UTC by its specification; some cameras write local time — their file name then holds it
  for (const k of ['QuickTime:CreateDate', ...ofBase(tags, 'MediaCreateDate', /^Track\d+$/), ...ofBase(tags, 'TrackCreateDate', /^Track\d+$/)]) {
    const p = parseDate(tags[k]);
    if (!p || !p.timed) continue;
    const nd = nameDate(name);
    if (nd?.timed && keyOf(nd.wall) === keyOf({ ...p.wall, ms: 0 })) return { wall: p.wall, src: 'video', timed: true };
    const utc = keyOf(p.wall) - (p.offset ?? 0) * 60000;
    return { wall: localWall(utc), src: 'video-utc', offset: localOffset(localWall(utc)), timed: true };
  }
  const png = try1(['PNG:CreationTime', 'PNG:CreationDate'], 'png');
  if (png) return png;
  const nd = nameDate(name);
  if (nd) return { wall: nd.wall, src: 'name', timed: nd.timed };
  const ed = try1(ofBase(tags, 'ModifyDate', exif), 'edited');
  if (ed) return ed;
  if (lastModified > 0) return { wall: localWall(lastModified), src: 'file', timed: true };
  return null;
}

/** The camera that took it: make and model, as people say them ("Canon EOS 600D", not "Canon Canon EOS 600D"); '' if none. */
export function cameraOf(tags: Tags): string {
  const make = String(tags['IFD0:Make'] ?? tags['Keys:Make'] ?? tags['QuickTime:Make'] ?? tags['UserData:Make'] ?? '').trim().replace(/\s+/g, ' ');
  const model = String(tags['IFD0:Model'] ?? tags['Keys:Model'] ?? tags['QuickTime:Model'] ?? tags['UserData:Model'] ?? '').trim().replace(/\s+/g, ' ');
  // a make in capitals or small letters as people write it ("SONY" → "Sony", "samsung" → "Samsung"; "HTC", "LG" stay)
  const title = (w: string) => ((w.length > 3 && w === w.toUpperCase()) || w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w);
  const m0 = make.split(/[\s,]/)[0];
  if (!model) return m0 ? title(m0) : '';
  return m0 && !model.toLowerCase().startsWith(m0.toLowerCase()) ? `${title(m0)} ${model}` : model;
}
/** Which camera it was, to tell two of one model apart: make, model and serial number. */
export const cameraKey = (tags: Tags) => [cameraOf(tags), String(tags['ExifIFD:SerialNumber'] ?? tags['ExifIFD:InternalSerialNumber'] ?? tags['MakerNotes:SerialNumber'] ?? tags['MakerNotes:InternalSerialNumber'] ?? '').trim()].join('|');

/** The kinds of file the tab takes, by extension. */
export const PHOTO = /\.(jpe?g|jfif|heic|heif|hif|png|webp|avif|jxl|tiff?|gif|bmp)$/i;
export const RAW = /\.(dng|cr2|cr3|crw|nef|nrw|arw|srf|sr2|raf|rw2|rwl|orf|pef|srw|x3f|3fr|erf|kdc|mef|mos|iiq)$/i;
export const VIDEO = /\.(mp4|m4v|mov|qt|3gp|3g2|mts|m2ts|avi|mkv|webm|insv)$/i;
export const SIDECAR = /\.(xmp|aae|thm)$/i;
export type Kind = 'photo' | 'raw' | 'video' | 'sidecar';
export const kindOf = (name: string): Kind | null => (SIDECAR.test(name) ? 'sidecar' : RAW.test(name) ? 'raw' : VIDEO.test(name) ? 'video' : PHOTO.test(name) ? 'photo' : null);

/** A file found, and what was read of it. */
export interface Item {
  path: string;          // its path inside what was chosen ("Photos/Camera/IMG_1.jpg")
  size: number; lastModified: number;
  kind: Kind;
  tags: Tags | null;     // what ExifTool read (null: not read — a sidecar, or not yet)
  error?: string;        // ExifTool's error for it
  taken: Taken | null;
}
export const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
/** The name without its extension — "x" of "x.CR2.xmp" too (a sidecar named after its RAW). */
export function stemOf(name: string): string {
  let s = name.replace(/\.[^.]+$/, '');
  if (SIDECAR.test(name)) s = s.replace(/\.(jpe?g|heic|heif|png|tiff?|dng|cr2|cr3|nef|arw|raf|rw2|orf|pef|srw)$/i, '');
  return s;
}
/** What follows the stem: ".jpg", ".CR2.xmp". */
export const extOf = (name: string) => name.slice(stemOf(name).length);

const RANK: Record<Kind, number> = { photo: 0, raw: 1, video: 2, sidecar: 3 };
/** The files that belong together — in one folder, one name before the extension (a RAW and its JPEG, a Live Photo and its
 *  video, a photo and its sidecar) — and whose own dates agree (within 2 minutes: two cameras may both name a photo IMG_1234).
 *  Each group's lead gives the date: the photo with a date inside first. */
export function companions(items: Item[]): number[][] {
  const by = new Map<string, number[]>();
  items.forEach((it, i) => { const k = `${dirOf(it.path)}/${stemOf(baseOf(it.path)).toLowerCase()}`; if (!by.has(k)) by.set(k, []); by.get(k)!.push(i); });
  const out: number[][] = [];
  for (const g of by.values()) {
    const order = g.slice().sort((a, b) => leadScore(items[a]) - leadScore(items[b]) || a - b);
    const lead = order[0], lt = items[lead].taken;
    const with1 = [lead], alone: number[] = [];
    for (const i of order.slice(1)) {
      const t = items[i].taken;
      const agrees = !t || !INSIDE[t.src] || !lt || !INSIDE[lt.src] || Math.abs(keyOf(t.wall) - keyOf(lt.wall)) <= 120_000;
      (agrees ? with1 : alone).push(i);
    }
    out.push(with1);
    for (const i of alone) out.push([i]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
const leadScore = (it: Item) => (it.taken && INSIDE[it.taken.src] ? 0 : 10) + RANK[it.kind];

/** The tokens of a pattern. */
export const TOKENS = ['YYYY', 'YY', 'MM', 'MMM', 'DD', 'hh', 'mm', 'ss', 'name', 'camera', 'type'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The ready patterns. */
export const PRESETS: Array<{ id: string; pattern: string; words: string }> = [
  { id: 'dots', pattern: '{YYYY}-{MM}-{DD} {hh}.{mm}.{ss}', words: '2026-11-02 19.07.12' },
  { id: 'dash', pattern: '{YYYY}-{MM}-{DD}_{hh}-{mm}-{ss}', words: '2026-11-02_19-07-12' },
  { id: 'phone', pattern: '{YYYY}{MM}{DD}_{hh}{mm}{ss}', words: '20261102_190712' },
  { id: 'img', pattern: '{type}_{YYYY}{MM}{DD}_{hh}{mm}{ss}', words: 'IMG_20261102_190712 (videos VID_)' },
  { id: 'camera', pattern: '{YYYY}-{MM}-{DD} {hh}.{mm}.{ss} {camera}', words: '2026-11-02 19.07.12 Canon EOS 600D' },
];
/** Characters a name may not hold on Windows (and the control characters), and its end: no space or dot. */
export const safePart = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/[ .]+$/, '');
/** A pattern filled in for one photo: the new name before its extension. A date without a time (a WhatsApp image's name gives
 *  the day alone) leaves the time out, with what separates it ("2026-11-03", not "2026-11-03 00.00.00"). */
export function fillPattern(pattern: string, w: Wall, it: { name: string; camera: string; kind: Kind }, timed = true): string {
  const T = '\u0001';
  const v: Record<string, string> = {
    YYYY: String(w.y), YY: z2(w.y % 100), MM: z2(w.mo), MMM: MONTHS[w.mo - 1], DD: z2(w.d), hh: timed ? z2(w.h) : T, mm: timed ? z2(w.mi) : T, ss: timed ? z2(w.s) : T,
    name: stemOf(it.name), camera: safePart(it.camera) || 'camera', type: it.kind === 'video' ? 'VID' : 'IMG',
  };
  let s = pattern.replace(/\{(YYYY|YY|MMM|MM|DD|hh|mm|ss|name|camera|type)\}/g, (_, k) => v[k]);
  s = s.replace(/[ _.\-:]*\u0001(?:[ _.\-:]*\u0001)*/g, '');
  return safePart(s.replace(/\s*\{[^}]*\}\s*/g, ' ')) || 'photo';
}
/** What a pattern lacks to name photos by the date: the year, month and day. */
export function patternProblem(p: string): string | null {
  if (!p.trim()) return 'The pattern is empty.';
  if (!/\{(YYYY|YY)\}/.test(p) || !/\{(MM|MMM)\}/.test(p) || !/\{DD\}/.test(p)) return 'A pattern needs the year, the month and the day: {YYYY}, {MM} and {DD}.';
  const bad = p.match(/\{(?!(?:YYYY|YY|MMM|MM|DD|hh|mm|ss|name|camera|type)\})[^}]*\}/);
  if (bad) return `${bad[0]} is not one of the names a pattern takes.`;
  return null;
}

export interface RenameOpts {
  pattern: string;
  keepName: boolean;                       // the old name after the date: "2026-11-02 19.07.12 IMG_4471.jpg"
  lowerExt: boolean;                       // ".JPG" → ".jpg"
  folders: 'none' | 'year' | 'month' | 'day';
  undated: 'leave' | 'name' | 'file';      // photos without a date inside: left as they are, or named by the date in their name / the file's date
}
/** One file's new place, or why it keeps its own. */
export interface Move { i: number; from: string; to: string; same: boolean; why?: string }

/** The renames: every file's new path (its group's lead's date and the pattern; companions keep their own extensions), names
 *  that clash in a folder numbered " (2)", " (3)" … in the order the photos were taken (a burst's sub-seconds), names taken by
 *  other files of the folder avoided (compared without regard to case, as Windows and macOS compare them). `existing`: every
 *  path in the folders (the files not taken in too); `cameras`: each item's camera. */
export function planRenames(items: Item[], opts: RenameOpts, existing: string[], cameras: string[]): Move[] {
  const groups = companions(items);
  const root = items.length ? items[0].path.split('/')[0] : '';
  type Want = { g: number[]; dir: string; stem: string; key: number; lead: number };
  const wants: Want[] = [];
  const moves: Move[] = items.map((it, i) => ({ i, from: it.path, to: it.path, same: true }));
  for (const g of groups) {
    const lead = g[0], it = items[lead], t = it.taken;
    const why = !t ? 'no date' : !INSIDE[t.src] && (opts.undated === 'leave' || (opts.undated === 'name' && t.src !== 'name')) ? 'no date inside' : undefined;
    if (why) { for (const i of g) moves[i].why = why; continue; }
    const w = t!.wall;
    let stem = fillPattern(opts.pattern, w, { name: baseOf(it.path), camera: cameras[lead] || '', kind: it.kind }, t!.timed);
    if (opts.keepName) {
      const old = stemOf(baseOf(it.path));
      if (!stem.toLowerCase().includes(old.toLowerCase())) stem = safePart(`${stem} ${old}`);
    }
    const sub = opts.folders === 'none' ? dirOf(it.path) : opts.folders === 'year' ? `${root}/${w.y}` : opts.folders === 'month' ? `${root}/${w.y}/${w.y}-${z2(w.mo)}` : `${root}/${w.y}/${w.y}-${z2(w.mo)}-${z2(w.d)}`;
    wants.push({ g, dir: sub, stem, key: keyOf(w), lead });
  }
  // the names in each folder that stay taken: every file not being renamed; a file being renamed frees its name only for itself
  const moving = new Set(wants.flatMap((x) => x.g.map((i) => items[i].path.toLowerCase())));
  const taken = new Map<string, Set<string>>();
  const take = (dir: string, name: string) => { const k = dir.toLowerCase(); if (!taken.has(k)) taken.set(k, new Set()); taken.get(k)!.add(name.toLowerCase()); };
  for (const p of existing) if (!moving.has(p.toLowerCase())) take(dirOf(p), baseOf(p));
  const isFree = (dir: string, name: string) => !taken.get(dir.toLowerCase())?.has(name.toLowerCase());
  // each wanted name: a group keeps its name when that already is it; then the others in the order taken
  const byTarget = new Map<string, Want[]>();
  for (const w of wants) { const k = `${w.dir}/${w.stem}`.toLowerCase(); if (!byTarget.has(k)) byTarget.set(k, []); byTarget.get(k)!.push(w); }
  const exts = (w: Want) => w.g.map((i) => { const e = extOf(baseOf(items[i].path)); return opts.lowerExt ? e.toLowerCase() : e; });
  const already = (w: Want, stem: string) => w.g.every((i, k) => `${w.dir}/${stem}${exts(w)[k]}` === items[i].path);
  const assign = (w: Want, stem: string) => {
    const ex = exts(w);
    w.g.forEach((i, k) => {
      const to = `${w.dir}/${stem}${ex[k]}`;
      moves[i] = { i, from: items[i].path, to, same: to === items[i].path };
      take(w.dir, `${stem}${ex[k]}`);
    });
  };
  const fits = (w: Want, stem: string) => exts(w).every((e, k) => isFree(w.dir, `${stem}${e}`) || `${w.dir}/${stem}${e}`.toLowerCase() === items[w.g[k]].path.toLowerCase());
  for (const list of [...byTarget.values()].sort((a, b) => Math.min(...a.map((x) => x.key)) - Math.min(...b.map((x) => x.key)))) {
    list.sort((a, b) => Number(already(b, b.stem)) - Number(already(a, a.stem)) || a.key - b.key || items[a.lead].path.localeCompare(items[b.lead].path));
    for (const w of list) {
      let n = 1, stem = w.stem;
      while (!fits(w, stem)) stem = `${w.stem} (${++n})`;
      assign(w, stem);
    }
  }
  return moves;
}

/** A shift as ExifTool takes it: "Y:M:D h:m:s" (days as days) and its sign. */
export function shiftText(seconds: number): { shift: string; sign: 1 | -1 } {
  const sign: 1 | -1 = seconds < 0 ? -1 : 1;
  let s = Math.abs(Math.round(seconds));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return { shift: `0:0:${d} ${h}:${m}:${s}`, sign };
}
/** A shift in words: "1 hour 30 minutes later", "2 days earlier". */
export function shiftWords(seconds: number): string {
  if (!seconds) return 'no change';
  let s = Math.abs(Math.round(seconds));
  const parts: string[] = [];
  const unit = (n: number, one: string) => { if (n) parts.push(`${n} ${one}${n === 1 ? '' : 's'}`); };
  const d = Math.floor(s / 86400); s -= d * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); s -= m * 60;
  unit(d, 'day'); unit(h, 'hour'); unit(m, 'minute'); unit(s, 'second');
  return `${parts.join(' ')} ${seconds > 0 ? 'later' : 'earlier'}`;
}
/** The date tags a clock shift moves: the dates the camera wrote — EXIF's three (ExifTool's AllDates), XMP's, a video's —, each
 *  as the file has it; not the GPS's time (the satellites' clock is right) or an empty "0000:00:00". */
export const SHIFTED = /^(ExifIFD|IFD0|XMP-exif|XMP-xmp|XMP-photoshop|QuickTime|Keys|Track\d+|UserData|ItemList):(DateTimeOriginal|CreateDate|ModifyDate|DateCreated|CreationDate|MediaCreateDate|TrackCreateDate|ContentCreateDate)$/;
export function shiftOps(tags: Tags, seconds: number): DateOp[] {
  const { shift, sign } = shiftText(seconds);
  return Object.keys(tags).filter((k) => SHIFTED.test(k) && parseDate(tags[k])).sort().map((tag) => ({ tag, shift, sign }));
}
/** The dates written into a photo that has none: when it was taken and its zone; on a video, QuickTime's date in UTC. */
export function setOps(kind: Kind, w: Wall, offset: number): DateOp[] {
  if (kind === 'video') return [{ tag: 'QuickTime:CreateDate', value: exifText(wallOf(keyOf(w) - offset * 60000)) }];
  return [{ tag: 'EXIF:DateTimeOriginal', value: exifText(w) }, { tag: 'EXIF:CreateDate', value: exifText(w) }, { tag: 'EXIF:OffsetTimeOriginal', value: zoneText(offset) }];
}
/** The way back from set dates: the tags taken out again. */
export const unsetOps = (ops: DateOp[]): DateOp[] => ops.map((o) => ({ tag: o.tag, delete: true as const }));

/** The shift that makes a photo's date `shown` the time it was really taken. */
export const shiftFor = (shown: Wall, truth: Wall) => Math.round((keyOf(truth) - keyOf(shown)) / 1000);
/** Read "2026-11-02 19:07" / "2026-11-02T19:07:12" / "02/11/2026 19:07" (day first) as a wall-clock time. */
export function readTyped(v: string): Wall | null {
  const s = v.trim();
  const a = parseDate(s.replace(/^(\d{4})-(\d{2})-(\d{2})/, '$1:$2:$3'));
  if (a && a.timed) return a.wall;
  const m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m && valid(+m[3], +m[2], +m[1], +m[4], +m[5], m[6] ? +m[6] : 0)) return { y: +m[3], mo: +m[2], d: +m[1], h: +m[4], mi: +m[5], s: m[6] ? +m[6] : 0, ms: 0 };
  return null;
}

/** A row of the list. */
export function csvRows(items: Item[], moves: Move[], cameras: string[], done: Map<number, string>): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [['File', 'Kind', 'Date taken', 'From', 'Camera', 'New name', 'Done']];
  items.forEach((it, i) => {
    const m = moves[i], t = it.taken;
    rows.push([it.path, it.kind, t ? isoText(t.wall) : '', t ? SOURCE_WORDS[t.src] : 'no date', cameras[i] || '', m && !m.same ? m.to : '', done.get(i) || '']);
  });
  return rows;
}

/** Where a date came from, in a table's few words (SOURCE_WORDS in full). */
export const SOURCE_SHORT: Record<Source, string> = {
  original: 'Camera', digitized: 'Camera', xmp: 'Photo program', video: 'Video', 'video-utc': 'Video (UTC)', png: 'Picture',
  name: 'File name', edited: 'Last edit', file: 'File date',
};
/** The list as text for a spreadsheet: a value quoted where it holds a comma, a quotation mark or a line break; CRLF; a
 *  byte-order mark first (Excel then reads it as UTF-8). */
export function csvText(rows: Array<Array<string | number>>): string {
  const q = (v: string | number) => { const s = String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return `﻿${rows.map((r) => r.map(q).join(',')).join('\r\n')}\r\n`;
}
/** The UTC offsets in use (minutes east), for "the camera was set to one zone, the photos were taken in another". */
export const ZONES = [-720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525, 540, 570, 600, 630, 660, 720, 765, 780, 840];
/** A wall-clock time in a few words: "2 Nov 2026, 18:07:12" ("2 Nov 2026" for a day alone). */
export function wallWords(w: Wall, timed = true): string {
  const d = `${w.d} ${MONTHS[w.mo - 1]} ${w.y}`;
  return timed ? `${d}, ${z2(w.h)}:${z2(w.mi)}:${z2(w.s)}` : d;
}
/** The value of an <input type="datetime-local"> ("2026-11-02T19:07" or "…T19:07:12") as a wall-clock time. */
export function readLocalInput(v: string): Wall | null {
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
  if (!m || !valid(+m[1], +m[2], +m[3], +m[4], +m[5], m[6] ? +m[6] : 0)) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: m[6] ? +m[6] : 0, ms: 0 };
}
/** A wall-clock time as an <input type="datetime-local">'s value (seconds included). */
export const localInputValue = (w: Wall) => `${w.y}-${z2(w.mo)}-${z2(w.d)}T${z2(w.h)}:${z2(w.mi)}:${z2(w.s)}`;
