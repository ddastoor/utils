import './styles.css';
import { CATEGORIES, TOOLS, TOOL_BY_ID, type Tool, type CatId } from './registry';
import { searchTools, initSearch } from './search';
import { releaseAll, setIdle } from './lifecycle';
import { h, ic, clear, errMsg, toast, DOWNLOAD_FAILED, type Cleanup } from './ui';
import { isMobile } from './platform';
import { favs, isFav, toggleFav, onFavChange } from './favorites';
import { appListFolded, setAppListFolded, onAppListChange } from './applist';
import './settings'; // the Settings' store: its sections, and the settings file after every change (to-do #39)

const available = (t: Tool) => t.platform === 'both' || (t.platform === 'pc') !== isMobile;
const visible = TOOLS.filter(available);
const toolsIn = (cat: CatId) => visible.filter((t) => t.cat === cat);
const cats = CATEGORIES.filter((c) => toolsIn(c.id).length);
const favTools = () => favs().map((id) => TOOL_BY_ID.get(id)).filter((t): t is Tool => !!t && available(t));

/** What the two tab rows show. 'all' = home, 'fav' = favourites, or a category id. */
type Section = 'all' | 'fav' | CatId;
type Route = { kind: 'home' } | { kind: 'section'; section: Section } | { kind: 'tool'; tool: Tool; from?: 'fav' } | { kind: 'settings' };

// ------------------------------------------------------------------ layout
const searchInput = h('input', {
  // the tools this device can open (a phone searches 112, not "170+": PC-only tools are not offered there)
  class: 'search-input', type: 'search', placeholder: isMobile ? `Search ${visible.length} tools…` : `Search ${visible.length} tools…  ( / )`,
  'aria-label': 'Search tools', autocomplete: 'off', enterkeyhint: 'go', spellcheck: 'false',
});
const results = h('div', { class: 'search-results', role: 'listbox', hidden: true });
const search = h('div', { class: 'search' }, h('span', { class: 'search-ic' }, ic('Search')), searchInput, results);
const catBar = h('nav', { class: 'tabs tabs-cat', role: 'tablist', 'aria-label': 'Categories' });
const toolBar = h('nav', { class: 'tabs tabs-tool', role: 'tablist', 'aria-label': 'Tools', id: 'tool-tabs' });
// the list of apps folds away for more room for the app in use (to-do #27); the button stands beside the category row —
// not in the tool row, a tab list, which may hold only tabs
const foldBtn = h('button', { type: 'button', class: 'tab tab-fold', 'aria-controls': 'tool-tabs', hidden: true }) as HTMLButtonElement;
const view = h('main', { class: 'view', id: 'view' });

document.getElementById('app')!.append(
  h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/', 'aria-label': 'SuperUtils home' }, h('span', { class: 'brand-mark' }, ic('Zap')), h('span', { class: 'brand-name' }, 'SuperUtils')),
    search,
    h('a', { class: 'settings-link', href: '#/settings', title: 'Settings: your favorites, the apps’ settings and the settings files', 'aria-label': 'Settings' }, ic('Settings'), h('span', null, 'Settings')),
    h('span', { class: 'privacy', title: 'Everything runs in your browser. Files never leave your device.' }, ic('ShieldCheck'), h('span', null, 'Private · on-device'))),
  h('div', { class: 'navwrap' }, h('div', { class: 'catline' }, catBar, foldBtn), toolBar),
  view,
);
// the sticky tab rows' height (it changes when the list of apps folds, wraps or is hidden on the home page) for the page's
// scroll padding: a control the browser scrolls into view lands below the rows, not under them (styles.css, --navh)
const navwrap = document.querySelector<HTMLElement>('.navwrap')!;
new ResizeObserver(() => document.documentElement.style.setProperty('--navh', `${navwrap.offsetHeight}px`)).observe(navwrap);

// ------------------------------------------------------------------ tab rows
let lastSection: Section = 'all';
const lastInSection = new Map<Section, string>(); // in-memory only

function centerActive(bar: HTMLElement) {
  const on = bar.querySelector<HTMLElement>('.on');
  if (on) bar.scrollTo({ left: on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2, behavior: 'instant' as ScrollBehavior });
}

/** the tool row's list: how many apps, of which section — for the fold button */
let shown = { n: 0, of: '' };
function applyFold() {
  const folded = appListFolded(), has = shown.n > 0;
  foldBtn.hidden = !has;
  toolBar.hidden = !has || folded;
  foldBtn.setAttribute('aria-expanded', String(!folded));
  foldBtn.title = folded ? `Show the list of apps of ${shown.of}` : `Hide the list of apps of ${shown.of} — more room for the app in use`;
  clear(foldBtn).append(ic(folded ? 'ChevronDown' : 'ChevronUp'), h('span', { class: 'fold-label' }, folded ? `All ${shown.n} app${shown.n === 1 ? '' : 's'}` : 'Hide apps'));
  if (has && !folded) centerActive(toolBar);
}
foldBtn.addEventListener('click', () => setAppListFolded(!appListFolded()));
onAppListChange(applyFold);

function renderTabs(section: Section, activeTool?: Tool) {
  const favCount = favTools().length;
  const sectionTab = (id: Section, title: string, icon: string, extra?: string) => h('a', {
    class: ['tab', id === section && 'on', id === 'fav' && 'tab-fav'], role: 'tab', 'aria-selected': String(id === section),
    href: id === 'all' ? '#/' : `#/c/${id}`,
  }, ic(icon), h('span', null, title), extra ? h('span', { class: 'tab-count' }, extra) : null);
  clear(catBar).append(
    sectionTab('all', 'All', 'LayoutGrid'),
    sectionTab('fav', 'Favorites', 'Star', favCount ? String(favCount) : undefined),
    ...cats.map((c) => sectionTab(c.id, c.title, c.icon)),
  );
  const list = section === 'all' ? [] : section === 'fav' ? favTools() : toolsIn(section);
  shown = { n: list.length, of: section === 'fav' ? 'Favorites' : CATEGORIES.find((c) => c.id === section)?.title ?? '' };
  clear(toolBar).append(...list.map((t) => h('a', {
    class: ['tab', 'tab-tool', t.id === activeTool?.id && 'on'], role: 'tab', 'aria-selected': String(t.id === activeTool?.id),
    href: section === 'fav' ? `#/${t.id}?from=fav` : `#/${t.id}`,
  }, ic(t.icon), h('span', null, t.title))));
  centerActive(catBar); applyFold();
}

// ------------------------------------------------------------------ star button & tiles
function starButton(t: Tool, cls = 'star') {
  const b = h('button', { type: 'button', class: [cls, isFav(t.id) && 'on'], 'aria-pressed': String(isFav(t.id)), title: isFav(t.id) ? 'Remove from favorites' : 'Add to favorites' }, ic('Star'));
  b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const tl = b.closest<HTMLElement>('.tile');
    starAt = tl ? { href: tl.getAttribute('href') || '', top: tl.getBoundingClientRect().top, index: [...view.querySelectorAll('.tile-star')].indexOf(b) } : null;
    const on = toggleFav(t.id);
    toast(on ? `★ ${t.title} added to Favorites` : `${t.title} removed from Favorites`, on ? 'ok' : 'info', 1800);
  });
  return b;
}

function tile(t: Tool, from?: 'fav') {
  return h('a', { class: 'tile', href: `#/${t.id}${from ? '?from=fav' : ''}` },
    h('span', { class: 'tile-ic' }, ic(t.icon)),
    h('span', { class: 'tile-text' }, h('strong', null, t.title, t.platform !== 'both' ? h('span', { class: 'badge' }, t.platform === 'pc' ? 'PC' : 'Mobile') : null), h('small', null, t.desc)),
    starButton(t, 'star tile-star'));
}

function favEmpty() {
  return h('div', { class: 'empty' }, h('span', { class: 'empty-ic' }, ic('Star')), h('strong', null, 'No favorites yet'),
    h('p', { class: 'muted' }, 'Tap the ☆ star on any tool (on its page or its card) to pin it here for quick access. Favorites are saved only in this browser.'));
}

// ------------------------------------------------------------------ views
let current: Route = { kind: 'home' };
let currentKey = ''; // the tool's hash without ?from= (see showTool)
let cleanup: Cleanup | null = null;
let abort: AbortController | null = null;
let currentTool: Tool | null = null;
let nav = 0; // bumped on every navigation: a tool whose code arrives after the user moved on (even back to the same tool) is not mounted

function teardown() {
  try { cleanup?.(); } catch (e) { console.error(e); }
  abort?.abort();
  cleanup = null; abort = null; currentTool = null; nav++;
  releaseAll(); // workers, wasm instances, models and caches of the tool we are leaving (src/lifecycle.ts)
}

/** "a, b and c" */
const andList = (xs: string[]) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** The apps this device does not offer, said on the start page (to-do #36): a phone hides the PC-only apps, a PC the
 *  mobile-only ones (CLAUDE.md §2, the platform model) — without a word, nobody could know they are there. A few are
 *  named; more are counted by category, with every name under "Show the n apps". */
function otherDevice(): HTMLElement | null {
  const other = TOOLS.filter((t) => !available(t));
  if (!other.length) return null;
  const n = other.length, apps = `${n} more app${n === 1 ? '' : 's'}`;
  const site = `${location.host}${location.pathname.replace(/\/(index\.html)?$/, '')}`;
  const groups = CATEGORIES.map((c) => ({ c, list: other.filter((t) => t.cat === c.id) })).filter((g) => g.list.length);
  const few = n <= 6;
  // a few apps by name (A → Z); more by category, the largest first (the list under it keeps the order of the tab row)
  const what = few ? andList(other.map((t) => t.title).sort((a, b) => a.localeCompare(b, 'en')))
    : andList([...groups].sort((a, b) => b.list.length - a.list.length).map((g) => `${g.c.title} (${g.list.length})`));
  return h('div', { class: 'note other-apps' }, ic(isMobile ? 'Monitor' : 'Smartphone'), h('div', null,
    h('p', null, h('strong', null, `${apps} on ${isMobile ? 'a computer' : 'a phone'}:`), ` ${what} — `,
      isMobile ? `made for a PC, ${n === 1 ? 'it is' : 'they are'} hidden on phones. ` : `${n === 1 ? 'it needs' : 'they need'} a phone’s sensors or touchscreen and ${n === 1 ? 'is' : 'are'} hidden on computers. `,
      'Open ', h('span', { class: 'other-site' }, site), ` on ${isMobile ? 'a computer' : 'your phone'} to use ${n === 1 ? 'it' : 'them'}.`),
    few ? null : h('details', { class: 'other-list' },
      h('summary', null, `Show the ${n} apps`),
      h('ul', null, groups.map((g) => h('li', null, h('strong', null, `${g.c.title} (${g.list.length}): `), g.list.map((t) => t.title).join(' · ')))))));
}

function showHome() {
  teardown(); setIdle(true);
  lastSection = 'all';
  renderTabs('all');
  document.title = 'SuperUtils';
  const fv = favTools();
  clear(view).append(
    h('section', { class: 'home-hero' },
      h('h1', null, 'SuperUtils'),
      h('p', { class: 'muted' }, `${visible.length} private tools that run entirely in your browser. Browse by category, search, or star your favorites.`),
      otherDevice()),
    h('section', { class: 'home-sec' }, h('h2', { class: 'sec-title' }, ic('Star'), 'Favorites'), fv.length ? h('div', { class: 'tiles' }, fv.map((t) => tile(t, 'fav'))) : favEmpty()),
    ...cats.map((c) => h('section', { class: 'home-sec' },
      h('h2', { class: 'sec-title' }, ic(c.icon), h('a', { href: `#/c/${c.id}` }, c.title), h('span', { class: 'sec-count' }, String(toolsIn(c.id).length))),
      h('div', { class: 'tiles' }, toolsIn(c.id).map((t) => tile(t))))),
  );
  window.scrollTo({ top: 0 });
}

function showSection(section: Section) {
  if (section === 'all') { showHome(); return; }
  teardown(); setIdle(true);
  lastSection = section;
  renderTabs(section);
  const cat = CATEGORIES.find((c) => c.id === section);
  const title = section === 'fav' ? 'Favorites' : cat!.title;
  document.title = `${title} · SuperUtils`;
  const list = section === 'fav' ? favTools() : toolsIn(section);
  clear(view).append(
    h('div', { class: 'tool-head' }, h('div', { class: 'tool-head-ic' }, ic(section === 'fav' ? 'Star' : cat!.icon)),
      h('div', null, h('h1', { class: 'tool-title' }, title), h('p', { class: 'tool-desc' }, section === 'fav' ? 'Your starred tools.' : `${list.length} tools`))),
    list.length ? h('div', { class: 'tiles' }, list.map((t) => tile(t, section === 'fav' ? 'fav' : undefined))) : favEmpty(),
  );
  window.scrollTo({ top: 0 });
}

/** The Settings page (#/settings; to-do #39): what the site keeps in this browser, section by section (src/settingspage.ts) */
/** the tab rows on the Settings page: the categories (the Favorites count up to date), none lit, no row of apps */
function settingsTabs() {
  renderTabs('all');
  catBar.querySelectorAll('.tab.on').forEach((t) => { t.classList.remove('on'); t.setAttribute('aria-selected', 'false'); });
}
async function showSettings() {
  teardown(); setIdle(true);
  currentKey = '';
  settingsTabs();
  document.title = 'Settings · SuperUtils';
  const body = h('div', { class: 'tool-body st-page' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Loading…'));
  clear(view).append(
    h('div', { class: 'tool-head' }, h('div', { class: 'tool-head-ic' }, ic('Settings')),
      h('div', { class: 'tool-head-text' }, h('h1', { class: 'tool-title' }, 'Settings'),
        h('p', { class: 'tool-desc' }, 'What SuperUtils keeps in this browser — your favorites and the apps’ settings — and the settings files that hold them.'))),
    body);
  window.scrollTo({ top: 0 });
  const my = nav;
  try {
    const { mountSettings } = await import('./settingspage');
    if (my !== nav) return;
    clear(body);
    cleanup = mountSettings(body);
  } catch (e) {
    console.error(e);
    if (my === nav) clear(body).append(loadFailed('Could not load the Settings', e));
  }
}

async function showTool(tool: Tool, from?: 'fav') {
  const section: Section = from === 'fav' && isFav(tool.id) ? 'fav' : tool.cat;
  // same tab: keep it, unless its own parameters changed (e.g. #/sharelink?d=… → #/sharelink "New message"); ?from= only picks the tab row
  const key = location.hash.replace(/([?&])from=[^&]*&?/, '$1').replace(/[?&]$/, '');
  if (currentTool?.id === tool.id && key === currentKey) { renderTabs(section, tool); return; }
  currentKey = key;
  teardown(); setIdle(!available(tool));
  currentTool = tool;
  lastSection = section;
  lastInSection.set(section, tool.id);
  renderTabs(section, tool);
  document.title = `${tool.title} · SuperUtils`;

  const body = h('div', { class: 'tool-body' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Loading…'));
  clear(view).append(
    h('div', { class: 'tool-head' },
      h('div', { class: 'tool-head-ic' }, ic(tool.icon)),
      h('div', { class: 'tool-head-text' },
        h('h1', { class: 'tool-title' }, tool.title, tool.platform !== 'both' ? h('span', { class: 'badge' }, tool.platform === 'pc' ? 'PC only' : 'Mobile only') : null),
        h('p', { class: 'tool-desc' }, tool.desc)),
      available(tool) ? starButton(tool, 'star head-star') : null), // a tool hidden on this device could never show up in its Favorites
    body,
  );
  window.scrollTo({ top: 0 });

  if (!available(tool)) {
    const msg = tool.platform === 'pc' ? 'This tool is available on desktop browsers only.' : 'This tool is made for phones (it uses the phone’s camera, motion sensors or touchscreen) — open it on your phone.';
    clear(body).append(h('div', { class: 'note note-warn' }, ic(tool.platform === 'pc' ? 'Monitor' : 'Smartphone'), h('div', null, msg)));
    return;
  }
  const ac = new AbortController();
  abort = ac;
  const my = nav;
  try {
    const mount = await tool.load();
    if (my !== nav) return;
    clear(body);
    const r = await mount(body, { isMobile, signal: ac.signal });
    if (my !== nav) { if (typeof r === 'function') r(); return; }
    if (typeof r === 'function') cleanup = r;
  } catch (e) {
    console.error(e);
    // a failed download of the tool's code is remembered by the browser for this page, so "try again" = reload (same tab reopens)
    if (my === nav) clear(body).append(loadFailed('Could not load this tool', e));
  }
}

/** The note of a tool whose code or engine could not be downloaded. A failed download is remembered by the browser for
 *  this page, so "Try again" reloads it (the same tab reopens). */
const loadFailed = (what: string, e: unknown) => h('div', { class: 'note note-err load-failed', role: 'alert' }, ic('TriangleAlert'), h('div', null,
  h('div', null, `${what}: ${errMsg(e)}`),
  h('div', { class: 'muted' }, 'Check your internet connection, then try again.'),
  h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => location.reload() }, 'Try again')));
// An engine a tab fetches in the background (not awaited by its mount: a sample computed as the tab opens) failed to
// download and nothing caught it: the tab sat there without a word. It is said on the tab, once.
const unhandled = (reason: unknown, ev: Event) => {
  if (!DOWNLOAD_FAILED.test(errMsg(reason)) && !DOWNLOAD_FAILED.test(String((reason as any)?.message ?? reason ?? ''))) return;
  const body = view.querySelector('.tool-body');
  if (!body) return;
  ev.preventDefault(); console.warn('download failed:', reason);
  if (!body.querySelector('.load-failed')) body.prepend(loadFailed('Part of this tool could not be downloaded', reason));
};
window.addEventListener('unhandledrejection', (ev) => unhandled(ev.reason, ev));
window.addEventListener('error', (ev) => unhandled(ev.error ?? ev.message, ev));

function parse(): Route {
  let raw = location.hash.replace(/^#\/?/, '');
  try { raw = decodeURIComponent(raw); } catch { /* a malformed %-sequence (hand-edited or cut-off link): use it as typed → home */ }
  const [path, query = ''] = raw.split('?');
  if (!path) return { kind: 'home' };
  const m = /^c\/(\w+)$/.exec(path);
  if (m) {
    const s = m[1] as Section;
    if (s === 'fav' || s === 'all' || cats.some((c) => c.id === s)) return { kind: 'section', section: s };
    return { kind: 'home' };
  }
  if (path === 'settings') return { kind: 'settings' };
  const tool = TOOL_BY_ID.get(path);
  if (tool) return { kind: 'tool', tool, from: /(^|&)from=fav/.test(query) ? 'fav' : undefined };
  return { kind: 'home' };
}

function route() {
  current = parse();
  document.querySelector('.settings-link')?.toggleAttribute('aria-current', current.kind === 'settings');
  if (current.kind === 'home') showHome();
  else if (current.kind === 'section') showSection(current.section);
  else if (current.kind === 'settings') void showSettings();
  else showTool(current.tool, current.from);
}
window.addEventListener('hashchange', route);

/** the card whose star was just clicked: where it stood on the screen, to keep it there when the page is drawn again */
let starAt: { href: string; top: number; index: number } | null = null;
onFavChange(() => {
  // refresh counts, tab rows and any visible star buttons / lists
  if (current.kind === 'tool') {
    renderTabs(lastSection === 'fav' && !isFav(current.tool.id) ? current.tool.cat : lastSection, current.tool);
    document.querySelectorAll<HTMLElement>('.head-star').forEach((b) => { const on = isFav(current.kind === 'tool' ? current.tool.id : ''); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  } else if (current.kind === 'settings') settingsTabs(); // the page's own list follows the store (src/settingspage.ts): it is not drawn again
  else {
    // the start page or a category, drawn again with the star: the card clicked stays where it was on the screen and its star
    // keeps the focus (it scrolled to the top, and a keyboard lost its place); a card gone (unstarred in Favorites): the next one's
    const at = starAt, y = scrollY, focused = !!at && document.activeElement?.classList.contains('tile-star');
    starAt = null;
    route();
    const tl = at && view.querySelector<HTMLElement>(`.tile[href="${CSS.escape(at.href)}"]`);
    window.scrollTo({ top: tl ? scrollY + tl.getBoundingClientRect().top - at.top : y, behavior: 'instant' as ScrollBehavior });
    if (focused && at) {
      const stars = view.querySelectorAll<HTMLElement>('.tile-star');
      (tl?.querySelector<HTMLElement>('.tile-star') ?? stars[Math.min(at.index, stars.length - 1)])?.focus({ preventScroll: true });
    }
  }
});

// ------------------------------------------------------------------ search
let hits: Tool[] = [];
let sel = 0;
// the search engine (textcore.wasm, ranking in C) loads the first time the search box is used, not at start-up
let searchReady: Promise<void> | null = null;
const ensureSearch = () => (searchReady ||= initSearch().catch((e) => { searchReady = null; throw e; }));
function renderResults() {
  const q = searchInput.value;
  hits = searchTools(visible, q).slice(0, 12);
  sel = Math.max(0, Math.min(sel, hits.length - 1));
  results.hidden = !q.trim();
  clear(results).append(...(hits.length ? hits.map((t, i) => {
    const cat = CATEGORIES.find((c) => c.id === t.cat)!;
    return h('button', {
      class: ['result', i === sel && 'sel'], role: 'option', 'aria-selected': String(i === sel),
      onmousedown: (e: Event) => e.preventDefault(), onclick: () => pick(t),
    }, ic(t.icon), h('span', { class: 'result-text' }, h('strong', null, t.title, isFav(t.id) ? ' ★' : ''), h('small', null, `${cat.title} · ${t.desc}`)));
  }) : [h('div', { class: 'result-empty' }, 'No matching tool')]));
}
function closeSearch() { searchInput.value = ''; hits = []; sel = 0; results.hidden = true; }
function pick(t: Tool) {
  closeSearch();
  searchInput.blur();
  location.hash = `#/${t.id}`;
}
searchInput.addEventListener('input', async () => { sel = 0; await ensureSearch(); renderResults(); });
// The list is hidden a moment after the box loses the focus (a click on a result must still arrive). If the reader is
// back in the box by then — Enter on a result, then "/" and a new word — the list stays: hiding it left a box with
// text in it and no results until the next keystroke.
let hideTimer = 0;
searchInput.addEventListener('focus', () => { clearTimeout(hideTimer); ensureSearch().then(() => { if (searchInput.value) renderResults(); }); });
searchInput.addEventListener('blur', () => { clearTimeout(hideTimer); hideTimer = window.setTimeout(() => { if (document.activeElement !== searchInput) results.hidden = true; }, 120); });
searchInput.addEventListener('keydown', async (e) => {
  if (e.isComposing) return; // Enter that confirms an IME composition is not "open the top match"
  if (e.key === 'Enter') { e.preventDefault(); await ensureSearch(); renderResults(); if (hits[sel]) pick(hits[sel]); } // always rank what is in the box now
  else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.max(0, Math.min(sel + 1, hits.length - 1)); renderResults(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); renderResults(); }
  else if (e.key === 'Escape') { closeSearch(); searchInput.blur(); }
});
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;                 // a tab took the key (the Markdown Editor's Ctrl+K inserts a link)
  const tgt = e.target as HTMLElement;
  const typing = tgt && (tgt.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName));
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

// A file dropped beside a drop zone must not make the browser open it in place of the app (losing the work in the tab).
for (const type of ['dragover', 'drop'] as const) window.addEventListener(type, (e) => {
  if (e.defaultPrevented || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; // a drop zone took it / not a file
  e.preventDefault();
  if (type === 'dragover') e.dataTransfer.dropEffect = 'none';
});

route();
