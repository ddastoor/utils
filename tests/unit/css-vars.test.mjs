// Every CSS custom property the app uses is defined (src/styles.css): an undefined one falls back silently — the
// Passport tab's colour chips used var(--card, #fff), never defined, and were white with the dark theme's light text.
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
export default async (t) => {
  const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  const files = [], sheets = []; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.ts$/.test(f)) files.push(p); else if (/\.css$/.test(f)) sheets.push(p); } })(fileURLToPath(new URL('../../src', import.meta.url)));
  // the tabs' own stylesheets (scripts/split-tab-css.py) use the tokens of styles.css and may define their own
  const all = sheets.map((p) => [p.split('/src/')[1], readFileSync(p, 'utf8')]);
  const defined = new Set(all.flatMap(([, c]) => [...c.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])));
  const uses = all.flatMap(([f, c]) => [...c.matchAll(/var\((--[\w-]+)/g)].map((m) => [f, m[1]]));
  t.ok(sheets.length > 1 && all.some(([f]) => f === 'styles.css'), `${sheets.length} stylesheets read`);
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/var\((--[\w-]+)|col\('(--[\w-]+)'\)|getPropertyValue\('(--[\w-]+)'\)/g)) uses.push([f.split('/src/')[1], m[1] || m[2] || m[3]]);
  const missing = uses.filter(([, v]) => !defined.has(v));
  t.ok(uses.length > 100, `${uses.length} uses of ${new Set(uses.map((u) => u[1])).size} custom properties`);
  t.ok(!missing.length, `every custom property used is defined ${missing.map(([f, v]) => `${v} in ${f}`).join(', ')}`);
  // the two themes define the same colour tokens
  const dark = /@media \(prefers-color-scheme: dark\)\s*\{\s*:root[^{]*\{([^}]*)\}/.exec(css)?.[1] || '';
  const light = /:root\s*\{([^}]*)\}/.exec(css)?.[1] || '';
  const names = (s) => new Set([...s.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const L = names(light), D = names(dark), colours = [...L].filter((v) => /#|rgb|hsl|color-mix/.test(new RegExp(`${v}\\s*:\\s*([^;]+)`).exec(light)?.[1] || ''));
  const notDark = colours.filter((v) => !D.has(v) && !['--code-bg'].includes(v));
  t.ok(D.size > 5 && !notDark.length, `every colour token of the light theme has a dark value (${D.size} in the dark theme) ${notDark.join(', ')}`);
  // a primary button's text on its colour, and on its hover colour, at least 4.5 : 1 in both themes (WCAG 1.4.3) — the light theme's
  // hover colour #6366f1 gave white text 4.47 : 1 (found by the GIF Maker's suite, the pointer resting on its Download button)
  const hex = (block, v) => new RegExp(`${v}\\s*:\\s*(#[0-9a-f]{6})`, 'i').exec(block)?.[1];
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [theme, block] of [['light', light], ['dark', dark]]) {
    const ink = hex(block, '--accent-ink'), pairs = ['--accent', '--accent-2'].map((v) => [v, hex(block, v), ink && hex(block, v) ? ratio(ink, hex(block, v)) : 0]);
    t.ok(pairs.every(([, , r]) => r >= 4.5), `${theme}: a primary button's text (${ink}) on its colour and its hover colour, 4.5 : 1 and more (${pairs.map(([v, c, r]) => `${v} ${c} ${r.toFixed(2)}`).join(', ')})`);
  }
};
