// The Duplicate Photo Finder's reckoning (no DOM): which photos to compare, what a pair of them is, the groups, the photo
// each group keeps, the list as CSV, and the words. The pixels are imgproc.wasm's — Meta's PDQ (wasm/imgproc/pdq.c) and the
// check of a pair (wasm/imgproc/dup.c) — run in src/workers/dupphotos.worker.ts.
import { plural, csvOf, dateText } from './spacemap';
import { bytesText } from './backup';

/** Each photo is squeezed whole to SIDE × SIDE before it is hashed and compared: PDQ's box filter (3) and decimation (5) are
 *  symmetric there, so a copy turned or mirrored hashes exactly as one of the photo's eight turns. */
export const SIDE = 320;
/** PDQ bits within which two photos are compared pixel by pixel. */
export const NEAR = 90;
/** … within which a copy may be the same picture (saved again, resized, its colours changed, turned): looked at round the same
 *  place; further, an edited copy (cropped a little, a sticker or a stamp): looked at over scales and shifts. */
export const SAME = 31;
/** How many of its nearest photos each is compared with: a group of copies is still found (each copy's nearest are copies), and a
 *  gallery of a thousand screenshots of one app costs at most K checks a photo. */
export const K = 8;
/** What a check must show (measured on 114 pictures and 30 kinds of copies — docs/WASM-AUDIT.md): the same picture, 80 % of the
 *  blocks alike; an edited copy, a correlation of 0.9 at 64 × 64 and 93 % of the blocks alike (two photos of one desk with a
 *  different card on it: 86 %). */
export const SAME_BLOCKS = 0.8, EDIT_COARSE = 0.9, EDIT_BLOCKS = 0.93;

export type Kind = 'file' | 'same' | 'edited';
const RANK: Record<Kind, number> = { file: 0, same: 1, edited: 2 };

export interface Photo {
  name: string; path: string; size: number; time: number;  // the file's name, its path in what was chosen, bytes, last change (ms)
  w: number; h: number;                                    // its pixels, upright (0 until read)
  quality: number;                                         // PDQ's quality (−1: could not be read)
}
/** Two photos to compare: j turned by `turn` looks like i (dup.c's turns); wide: an edited copy is looked for. */
export interface Pair { i: number; j: number; d: number; turn: number; wide: boolean }
/** Two photos found to be copies of each other. */
export interface Link { i: number; j: number; kind: Kind; turn: number; d: number; blocks: number }
/** A check's answer (dup.c): added — the small blocks where something was put on one of the two (a sticker, a stamp). */
export interface Check { coarse: number; blocks: number; added?: number; stopped: boolean }
/** The finer look's answer (dup.c's p_dup_fine): the blocks that differ at the photos' own resolution — a few characters
 *  changed, something added — and its map of the photo kept's 16 × 16 parts (0 differs, 1 alike, 255 not compared). */
export interface Fine { unlike: number; blocks: number; dx: number; dy: number; map: Uint8Array }

/** Two photos the check finds to be the same picture are looked at again at the smaller one's own resolution, at most FINE px
 *  long (at 320 × 320 two screenshots of one app — two payments, two balances — are alike: a few characters changed is too
 *  small to see there). */
export const FINE = 1024;
/** The long side of the stand-in the worker keeps for a photo it cannot decode itself (HEIC: the page decodes it) — the finer
 *  look reads the stand-in (src/workers/dupphotos.worker.ts keeps the same number). */
export const STAND = 640;
/** The size the finer look draws both photos at: the smaller one's own resolution (each photo's long side as the worker will
 *  decode it: aLong, bLong), at most FINE px long, in the shape of photo a (aw × ah upright; the other is drawn to it); null
 *  when that is under 48 px — nothing to read in it. */
export function fineSize(aw: number, ah: number, aLong: number, bLong: number): [number, number] | null {
  const L = Math.min(FINE, Math.round(aLong), Math.round(bLong));
  if (!(aw > 0 && ah > 0) || !(L >= 48)) return null;
  return aw >= ah ? [L, Math.max(48, Math.round((L * ah) / aw))] : [Math.max(48, Math.round((L * aw) / ah)), L];
}
/** Whether a check found the two at the same place and size (the finer look compares them there, a few pixels either way):
 *  its scale within 2 % of 1 and its shift within 1.5 of the 320 px. */
export const samePlace = (c: { scale: number; dx: number; dy: number }) => Math.abs(c.scale - 1) < 0.02 && Math.abs(c.dx) <= 1.5 && Math.abs(c.dy) <= 1.5;

/** The turn that undoes each turn (a quarter left ⇄ a quarter right; the others undo themselves). */
export const INV = [0, 3, 2, 1, 4, 5, 6, 7];
// each turn as dup.c's dup_turn makes it: out(p) = in(M p), M = [a, b, c, d] on coordinates from the middle
const MAT = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0], [1, 0, 0, -1], [-1, 0, 0, 1], [0, 1, 1, 0], [0, -1, -1, 0]];
const mul = (A: number[], B: number[]) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
const turnOf = (M: number[]) => MAT.findIndex((x) => x.every((v, k) => v === M[k]));

/** A member's turn against the photo kept, in words: the member is the photo kept, turned so. */
export const TURN_WORDS = ['', 'turned a quarter to the left', 'upside down', 'turned a quarter to the right', 'flipped top to bottom', 'mirrored', 'mirrored and turned', 'mirrored and turned'];

/** p_pdq_near's rows for photos i0 … i1 − 1 (k entries each: j, distance, turn) added to the pairs to compare: each pair once
 *  (i < j, its turn read from i's side). */
export function addNear(pairs: Map<number, Pair>, n: number, near: Int32Array, i0: number, i1: number, k: number, maxd = NEAR) {
  for (let i = i0; i < i1; i++)
    for (let r = 0; r < k; r++) {
      const o = ((i - i0) * k + r) * 3, j = near[o], d = near[o + 1], t = near[o + 2];
      if (j < 0 || d > maxd || j === i) continue;
      const a = Math.min(i, j), b = Math.max(i, j), key = a * n + b;
      if (pairs.has(key)) continue;
      pairs.set(key, { i: a, j: b, d, turn: i === a ? t : INV[t], wide: d > SAME });
    }
}

/** What a checked pair is: the same picture, an edited copy, or nothing (they only look alike). A copy as near as the same
 *  picture with something put on it — a sticker, a stamp: dup.c's `added` — is an edited copy (not marked at first); so is
 *  one the finer look finds changed (`fine`: its answer, null when it could not be had, undefined when not looked at). */
export function verdict(p: Pair, c: Check, fine?: Fine | null): Kind | null {
  if (c.stopped) return null;
  if (!p.wide) {
    if (c.blocks < SAME_BLOCKS) return null;
    return (c.added ?? 0) > 0 || fine === null || (fine && fine.unlike > 0) ? 'edited' : 'same';
  }
  return c.coarse >= EDIT_COARSE && c.blocks >= EDIT_BLOCKS ? 'edited' : null;
}

/** The order of the pairs to check: those of a group of photos together (so that a photo decoded for one pair serves the next),
 *  nearest first inside it; and a pair whose two photos are already found to be copies is not checked again. */
export function checkOrder(n: number, pairs: Pair[]): Pair[] {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (const p of pairs) { const a = find(p.i), b = find(p.j); if (a !== b) parent[a] = b; }
  return pairs.slice().sort((x, y) => find(x.i) - find(y.i) || x.d - y.d || x.i - y.i || x.j - y.j);
}

/** Union-find kept while the checks come in: `same(i, j)` says whether i and j are already one group (that pair needs no check). */
export class Joined {
  private p: Int32Array;
  constructor(n: number) { this.p = Int32Array.from({ length: n }, (_, i) => i); }
  find(x: number): number { const p = this.p; while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }
  join(a: number, b: number) { const x = this.find(a), y = this.find(b); if (x !== y) this.p[x] = y; }
  same(a: number, b: number) { return this.find(a) === this.find(b); }
}

export interface Member { idx: number; kind: Kind; turn: number; d: number; blocks: number }
export interface Group { members: Member[]; keeper: number; kind: Kind }

/** The photo a group keeps: the most pixels, then the one changed first (the original came first), then the larger file, then
 *  the shorter path. */
export function keeperOf(idx: number[], photos: Photo[]): number {
  return idx.slice().sort((a, b) => {
    const A = photos[a], B = photos[b];
    return B.w * B.h - A.w * A.h || A.time - B.time || B.size - A.size || A.path.length - B.path.length || a - b;
  })[0];
}

/** The groups: photos joined by links, each member's relation to the photo kept — the loosest link on its best path to it
 *  (the same file before the same picture before an edited copy) and its turn against it. Largest groups first. `keep`: a
 *  photo chosen to keep instead (by any photo of its group). */
export function groupsOf(photos: Photo[], links: Link[], keep: Set<number> = new Set()): Group[] {
  const n = photos.length, J = new Joined(n), adj = adjacency(links);
  for (const l of links) J.join(l.i, l.j);
  const comp = new Map<number, number[]>();
  for (const x of adj.keys()) { const r = J.find(x); if (!comp.has(r)) comp.set(r, []); comp.get(r)!.push(x); }
  const out: Group[] = [];
  for (const idx of comp.values()) {
    if (idx.length < 2) continue;
    idx.sort((a, b) => a - b);
    const chosen = idx.find((x) => keep.has(x));
    out.push(groupFor(idx, chosen ?? keeperOf(idx, photos), adj));
  }
  return out.sort((a, b) => b.members.length - a.members.length || a.members[0].idx - b.members[0].idx);
}
const adjacency = (links: Link[]) => {
  const adj = new Map<number, Link[]>();
  for (const l of links) for (const x of [l.i, l.j]) { if (!adj.has(x)) adj.set(x, []); adj.get(x)!.push(l); }
  return adj;
};
/** One group's members against the photo kept. */
function groupFor(idx: number[], keeper: number, adj: Map<number, Link[]>): Group {
  // the best path from the photo kept to each member: the least "loosest kind" first (a bottleneck search over three ranks)
  const best = new Map<number, { rank: number; M: number[]; d: number; blocks: number }>();
  best.set(keeper, { rank: -1, M: MAT[0], d: 0, blocks: 1 });
  for (let rank = 0; rank <= 2; rank++) {
    const queue = [...best.keys()];
    while (queue.length) {
      const x = queue.shift()!, bx = best.get(x)!;
      for (const l of adj.get(x) || []) {
        if (RANK[l.kind] > rank) continue;
        const y = l.i === x ? l.j : l.i;
        if (best.has(y)) continue;
        // l: photo j turned by l.turn looks like photo i — keeper(p) = x(R_x p); i(p) = j(M p)
        const R = l.i === x ? mul(MAT[l.turn], bx.M) : mul(MAT[INV[l.turn]], bx.M);
        best.set(y, { rank: Math.max(bx.rank, RANK[l.kind]), M: R, d: l.i === keeper || l.j === keeper ? l.d : -1, blocks: l.blocks });
        queue.push(y);
      }
    }
  }
  const KINDS: Kind[] = ['file', 'same', 'edited'];
  const members: Member[] = idx.map((x) => {
    if (x === keeper) return { idx: x, kind: 'file' as Kind, turn: 0, d: 0, blocks: 1 };
    const b = best.get(x)!;
    return { idx: x, kind: KINDS[Math.max(0, b.rank)], turn: INV[turnOf(b.M)], d: b.d, blocks: b.blocks };
  });
  // the photo kept first, then the closest relations, then the order chosen
  members.sort((a, b) => (a.idx === keeper ? -1 : b.idx === keeper ? 1 : RANK[a.kind] - RANK[b.kind] || a.idx - b.idx));
  const kind = members.slice(1).reduce<Kind>((k, m) => (RANK[m.kind] > RANK[k] ? m.kind : k), 'file');
  return { members, keeper, kind };
}

/** Marked for removal at first: the copies of the same file and of the same picture (never an edited copy — look first). */
export const markedAtFirst = (m: Member, g: Group) => m.idx !== g.keeper && m.kind !== 'edited';

/** A member's relation in words. */
export function relationText(m: Member, g: Group): string {
  if (m.idx === g.keeper) return 'Kept';
  const t = TURN_WORDS[m.turn];
  if (m.kind === 'file') return 'The same file';
  if (m.kind === 'same') return t ? `The same picture, ${t}` : 'The same picture';
  return t ? `An edited copy, ${t}` : 'An edited copy';
}
/** A group's heading. */
export const GROUP_WORDS: Record<Kind, string> = {
  file: 'Exact copies — the same file more than once',
  same: 'The same picture — saved again, resized, its colours changed, turned or mirrored',
  edited: 'Edited copies — cropped a little, something added or changed: look before removing',
};

/** The groups' numbers: how many, the extra copies, and the bytes the marked ones take. */
export function summary(groups: Group[], photos: Photo[], marked: Set<number>) {
  let extra = 0, bytes = 0;
  const by: Record<Kind, number> = { file: 0, same: 0, edited: 0 };
  for (const g of groups) { extra += g.members.length - 1; by[g.kind]++; }
  for (const i of marked) bytes += photos[i].size;
  return { groups: groups.length, extra, marked: marked.size, bytes, by };
}
export function summaryText(s: ReturnType<typeof summary>): string {
  if (!s.groups) return 'No duplicates found.';
  return `${plural(s.groups, 'group')} of copies · ${plural(s.extra, 'extra copy', 'extra copies')} · ${plural(s.marked, 'photo')} marked to remove (${bytesText(s.bytes)})`;
}

/** A local date and time as a spreadsheet reads it ("2026-12-10 08:30:00"). */
export function stampText(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms), z = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

/** The list as CSV for Excel: a row a photo of a group — its group, the action, the relation, its path, bytes, pixels, date. */
export function listCsv(groups: Group[], photos: Photo[], marked: Set<number>): string {
  const rows: Array<Array<string | number>> = [['Group', 'Action', 'Relation', 'File', 'Bytes', 'Width', 'Height', 'Changed', 'PDQ distance', 'Blocks alike']];
  groups.forEach((g, k) => {
    for (const m of g.members) {
      const p = photos[m.idx];
      const action = m.idx === g.keeper ? 'Keep' : marked.has(m.idx) ? 'Remove' : 'Keep for now';
      rows.push([k + 1, action, relationText(m, g), p.path, p.size, p.w, p.h, stampText(p.time), m.idx === g.keeper || m.d < 0 ? '' : m.d, m.idx === g.keeper ? '' : `${Math.round(m.blocks * 100)} %`]);
    }
  });
  return csvOf(rows);
}

/** A photo's line under its picture: pixels, bytes, date. */
export const photoLine = (p: Photo) => `${p.w && p.h ? `${p.w} × ${p.h} · ` : ''}${bytesText(p.size)} · ${dateText(p.time)}`;

/** The pictures this tab reads by name (the rest of a folder is left out). */
export const PHOTO_EXT = /\.(jpe?g|jfif|png|webp|gif|bmp|heic|heif|avif|tiff?)$/i;
