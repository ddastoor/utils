#!/usr/bin/env node
// The single-stroke fonts of the Printable Paper tab's letter-tracing sheets → src/lib/strokefonts.json (committed).
//
// Source: the npm package hersheytext 2.0.0 (MIT), its svg_fonts/HersheySans1.svg ("Hershey Sans 1-stroke": print with a
// single-storey a and g, as children learn them) and HersheyScript1.svg ("Hershey Script 1-stroke": joined cursive) —
// Dr. A. V. Hershey's fonts (U.S. National Bureau of Standards), converted to SVG fonts by Windell H. Oskay (Evil Mad
// Scientist). The package is not a devDependency: it pulls in an old cheerio. `npm pack` fetches it into
// node_modules/.cache/superutils-paper, and its sha512 is checked against the pin below.
//
// Each glyph: its advance and its strokes as absolute M / L / C commands in font units (1000 an em, y up), as the SVG font
// writes them; numbers rounded to a tenth of a unit. The font's measured cap height, x-height, ascender and descender
// (the guide lines of a tracing row are placed by them). Run: node scripts/make-stroke-fonts.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = 'hersheytext@2.0.0', TGZ = 'hersheytext-2.0.0.tgz';
const INTEGRITY = 'sha512-t8UPIWKpPKffT7QcGG8AWXen4zVpfMdlO5uq3cE8aNQGFxSEV/HoGAIFki6lioNi35WG73gaeW4VY3avxsJIrA==';
const FONTS = { print: 'HersheySans1', cursive: 'HersheyScript1' };
const OUT = join(ROOT, 'src/lib/strokefonts.json');

const cache = join(ROOT, 'node_modules/.cache/superutils-paper');
mkdirSync(cache, { recursive: true });
const tgz = join(cache, TGZ);
if (!existsSync(tgz)) execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', PKG, '--pack-destination', cache], { stdio: 'inherit', shell: process.platform === 'win32' });
const bytes = readFileSync(tgz);
const got = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
if (got !== INTEGRITY) throw new Error(`${TGZ}: integrity ${got}, expected ${INTEGRITY}`);

/** the files of a .tar (ustar): name → bytes */
function untar(tar) {
  const files = new Map();
  for (let o = 0; o + 512 <= tar.length;) {
    const head = tar.subarray(o, o + 512);
    if (head.every((b) => b === 0)) break;
    const str = (a, n) => new TextDecoder().decode(head.subarray(a, a + n)).replace(/\0.*$/s, '');
    const size = parseInt(str(124, 12).trim() || '0', 8), prefix = str(345, 155), name = (prefix ? `${prefix}/` : '') + str(0, 100);
    files.set(name, tar.subarray(o + 512, o + 512 + size));
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}
const files = untar(gunzipSync(bytes));

const ENT = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'" };
const unent = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
const attr = (s, n) => new RegExp(`\\s${n}="([^"]*)"`).exec(s)?.[1];
const r1 = (v) => Math.round(v * 10) / 10;

/** an SVG path of absolute M / L / C (and their implicit repeats) → [command, ...numbers][] */
function parsePath(d) {
  const toks = d.match(/[MLCmlcHhVvZzQqSsTtAa]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
  const out = []; let cmd = '', i = 0;
  const need = { M: 2, L: 2, C: 6 };
  while (i < toks.length) {
    if (/^[A-Za-z]$/.test(toks[i])) { cmd = toks[i++]; if (!need[cmd]) throw new Error(`path command ${cmd} not handled`); continue; }
    const n = need[cmd]; const nums = toks.slice(i, i + n).map(Number); i += n;
    if (nums.length !== n || nums.some((v) => !Number.isFinite(v))) throw new Error(`bad path ${d.slice(0, 60)}`);
    out.push([cmd, ...nums.map(r1)]);
    if (cmd === 'M') cmd = 'L'; // numbers after a moveto are linetos
  }
  return out;
}
const fmt = (segs) => segs.map(([c, ...n]) => c + n.join(' ')).join('');

const fonts = {};
for (const [key, file] of Object.entries(FONTS)) {
  const svg = new TextDecoder().decode(files.get(`package/svg_fonts/${file}.svg`));
  if (!svg) throw new Error(`${file}.svg not in ${TGZ}`);
  const face = /<font-face([\s\S]*?)\/>/.exec(svg)[1];
  const def = +attr(/<font\b[^>]*>/.exec(svg)[0], 'horiz-adv-x');
  const glyphs = {}, ext = {};
  for (const m of svg.matchAll(/<glyph\b([\s\S]*?)\/>/g)) {
    const a = m[1], u = attr(a, 'unicode'); if (u == null) continue;
    const ch = unent(u); if ([...ch].length !== 1) continue;
    const d = attr(a, 'd') || '', segs = d.trim() ? parsePath(d) : [];
    glyphs[ch] = [r1(+(attr(a, 'horiz-adv-x') ?? def)), fmt(segs)];
    const ys = segs.flatMap(([, ...n]) => n.filter((_, j) => j % 2 === 1));
    if (ys.length) ext[ch] = [Math.min(...ys), Math.max(...ys)];
  }
  const top = (chars) => Math.max(...[...chars].map((c) => ext[c][1]));
  const low = (chars) => Math.min(...[...chars].map((c) => ext[c][0]));
  fonts[key] = {
    name: attr(face, 'font-family'), file: `${file}.svg`, upm: +attr(face, 'units-per-em'), adv: def,
    // what the guide lines are placed by: capitals' tops (H E T), small letters' tops (x z v w), ascenders' (l d k b), descenders' (p q g y j)
    cap: top('HETIL'), x: top('xzvwu'), asc: top('ldkbh'), desc: low('pqgyj'),
    glyphs,
  };
  console.log(`${key}: ${fonts[key].name}, ${Object.keys(glyphs).length} glyphs, cap ${fonts[key].cap}, x ${fonts[key].x}, asc ${fonts[key].asc}, desc ${fonts[key].desc}`);
}

const json = {
  source: `${PKG} (npm, MIT) — svg_fonts/${Object.values(FONTS).join('.svg, ')}.svg; made by scripts/make-stroke-fonts.mjs`,
  notice: [
    'The Hershey Fonts were originally created by Dr. A. V. Hershey while working at the U. S. National Bureau of Standards.',
    'The format of the Font data in this distribution was originally created by James Hurt, Cognition, Inc., 900 Technology Park Drive, Billerica, MA 01821.',
    'Converted to SVG fonts by Windell H. Oskay, www.evilmadscientist.com, from "Hershey Fonts in SVG" by Marty McGuire.',
  ],
  fonts,
};
writeFileSync(OUT, `${JSON.stringify(json)}\n`);
console.log(`wrote ${OUT} (${(JSON.stringify(json).length / 1024).toFixed(1)} KB)`);
