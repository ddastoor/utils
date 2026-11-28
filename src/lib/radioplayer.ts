// World Radio's player (potentials #116): one <audio> for the whole site, outside every tab — so that with "Keep playing in other apps"
// (owner, 28 Nov 2026: "I should have an option to keep playing when I switch to another app") a station plays on while another app of
// the site is open, in a small player at the foot of the page (the station, pause / play, stop, back to World Radio). Off, leaving World
// Radio stops the sound, as every tab lets its things go (CLAUDE.md §4) — the sound is the one exception the owner asked for. A station
// that does not play is said, marked, and the next one of its list tried — a few at most in a row (owner: "A station that won't play …
// is skipped and the reason is said, never a silent failure"); the lock screen and the media keys know the station (Media Session); a
// sleep timer. The station's sound comes from its own server (CSP media-src https:); nothing else does.
// Two <audio> elements — "decks" — not one (to-do #41; owner, 28 Nov 2026: on a phone's lock screen "when I press next, it starts playing
// another song but that locked screen world radio card stops being shown"): a phone shows a page's media card while one of its media
// players lives, and a new source on an element tears that element's player down — the card went, and the next station's player did not
// bring it back on a locked phone. So the next station connects on the other deck while the one before waits, paused, with its source
// (its player alive, the card shown), and is let go once the new one sounds. Pause only pauses — the card stays, with Play —, and the
// connection is let go after RELEASE_MS; Play connects afresh either way (live, not a stale buffer).
import { h, button } from '../ui';
import { worldradioSettings } from '../settings';
import * as R from './radio';
import type { Station } from './radio';
import './radioplayer.css';

export type PlayState = 'idle' | 'connecting' | 'playing' | 'paused' | 'failed';
export interface PlayerView {
  state: PlayState; station: Station | null;
  /** why the station shown did not play ('' while it plays) */ reason: string;
  /** a line for what happened on the way (skipped stations, the sleep timer, the end of the list) */ note: string;
  /** the stream is playing but waiting for more sound */ buffering: boolean;
  /** the list Next and Previous move in, and its place */ list: readonly Station[]; index: number;
  /** when the sleep timer stops the sound (ms since the epoch), 0 = off */ sleepAt: number;
}
/** how long a station may take to start sending sound */
export const CONNECT_MS = 15000;
/** stations skipped in a row before the player stops trying */
export const MAX_SKIPS = 5;
/** how long a paused station keeps its connection (and the lock screen its card) */
export const RELEASE_MS = 120000;

let decks: HTMLAudioElement[] = [];
/** the deck of the station shown; the deck that keeps the lock screen's card while the next station connects (-1: none) */
let live = 0, held = -1, releaseTimer = 0, unlocked = false;
let list: Station[] = [], index = -1, station: Station | null = null, state: PlayState = 'idle', reason = '', note = '';
let attempt = 0, reconnects = 0, onTab = false, sleepAt = 0, sleepTimer = 0, fadeTimer = 0, fading = false, buffering = false, playingSince = 0;
/** the stations skipped on the way to the one that plays (said once it plays: the owner wants every reason said) */
let skippedLog: Array<{ name: string; why: string }> = [];
const failed = new Map<string, string>(); // station id → why it did not play (this visit)
const counted = new Set<string>(); // the directory's click count, once a station a visit
const subs = new Set<() => void>();

export const view = (): PlayerView => ({ state, station, reason, note, buffering, list, index, sleepAt });
export const failedWhy = (id: string) => failed.get(id) ?? '';
export function subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
function emit() { subs.forEach((f) => { try { f(); } catch { /* a view that is gone */ } }); drawMini(); session(); }

function makeDeck(): HTMLAudioElement {
  const a = document.createElement('audio');
  a.preload = 'none';
  a.setAttribute('aria-hidden', 'true');
  a.volume = worldradioSettings.get().volume;
  document.body.append(a); // outside every tab
  const mine = () => decks[live] === a;
  // paused from outside (the system, headphones taken out); not the end of a stream ('pause' comes first, then 'ended')
  a.addEventListener('pause', () => { if (mine() && state === 'playing' && !a.ended) { state = 'paused'; note = ''; buffering = false; emit(); releaseLater(); } });
  a.addEventListener('play', () => { if (mine() && state === 'paused' && has(a)) { state = 'connecting'; emit(); } });
  a.addEventListener('playing', () => { if (!mine()) return; const was = buffering; buffering = false; playingSince = Date.now(); if (state === 'connecting' || state === 'paused') { state = 'playing'; emit(); } else if (was) emit(); });
  a.addEventListener('waiting', () => { if (mine() && state === 'playing' && !buffering) { buffering = true; emit(); } });
  // a stream that ends or breaks while it plays: connected again once, then said — once more after it played a good while (a station
  // that drops its listeners now and then), not for ever (one that ends each time it starts)
  const broke = () => {
    if (!mine() || state !== 'playing' || !station) return;
    buffering = false;
    if (Date.now() - playingSince > 30000) reconnects = 0;
    if (reconnects++ < 1) { note = 'The stream broke off — connecting again…'; emit(); void reconnect(); } else fail(R.REASON.stopped, false);
  };
  a.addEventListener('ended', broke);
  a.addEventListener('error', broke);
  return a;
}
/** the two decks, made the first time a station is played */
function both(): HTMLAudioElement[] {
  if (!decks.length) decks = [makeDeck(), makeDeck()];
  return decks;
}
const has = (a: HTMLAudioElement) => !!a.getAttribute('src');
function release(a: HTMLAudioElement) { a.pause(); if (has(a)) { a.removeAttribute('src'); a.load(); } }
/** which deck is which, for the suites */
function mark() { decks.forEach((d, i) => { d.dataset.radio = i === live ? 'live' : i === held ? 'held' : 'standby'; }); }
/** a paused or failed player lets its connection go after a while (the lock screen's card with it) */
function releaseLater() {
  clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(() => {
    if (state === 'playing' || state === 'connecting') return;
    decks.forEach(release); held = -1; mark();
  }, RELEASE_MS);
}
/** iPhones let a page start sound only from a tap, element by element: the other deck is given the first tap too, so that Next — on
 *  the lock screen as well — can play on it */
function unlock() {
  if (unlocked) return;
  unlocked = true;
  for (const d of both()) if (d !== decks[live] && !has(d)) { try { const pr = d.play(); pr?.catch(() => { /* no source: only the tap counts */ }); d.pause(); } catch { /* an old browser */ } }
}
/** the deck the next station is tried on: the one before keeps the card (paused, its source kept) until the new one sounds */
function takeDeck(): HTMLAudioElement {
  both();
  if (held < 0 && has(decks[live])) { held = live; live = 1 - live; decks[held].pause(); }
  else if (held >= 0) live = 1 - held;
  release(decks[live]); // a station tried on it before
  mark();
  return decks[live];
}
/** the new station sounds: the deck that kept the card is let go */
function letHeldGo() { if (held >= 0 && held !== live) release(decks[held]); held = -1; mark(); }

/** the station's sound, or why it does not come (null: it plays) */
function tryStation(s: Station, my: number, a: HTMLAudioElement): Promise<string | null> {
  if (!R.isWebStream(s.url)) return Promise.resolve(R.REASON.notWeb);
  const mime = R.codecMime(s.codec, s.hls);
  if (mime && a.canPlayType(mime) === '') return Promise.resolve(s.hls ? R.REASON.hls : R.REASON.format(s.codec));
  const { src, upgraded } = R.streamUrl(s.url);
  return new Promise((resolve) => {
    let settled = false;
    const done = (why: string | null) => {
      if (settled) return; settled = true;
      clearTimeout(t); a.removeEventListener('playing', ok); a.removeEventListener('error', bad);
      resolve(my === attempt ? why : 'stale');
    };
    const ok = () => done(null);
    const bad = () => done(upgraded ? R.REASON.http : !s.ok ? R.REASON.broken(s.checked) : R.REASON.offline);
    const t = setTimeout(bad, CONNECT_MS);
    a.addEventListener('playing', ok);
    a.addEventListener('error', bad);
    a.src = src;
    a.play().catch((e: unknown) => {
      if ((e as Error)?.name === 'NotAllowedError') done(R.REASON.blocked);
      // AbortError: a newer station took the element — that attempt is stale; NotSupportedError comes with an 'error' event
    });
  });
}

async function start(i: number, auto: boolean): Promise<void> {
  const my = ++attempt;
  clearTimeout(releaseTimer);
  index = i; station = list[i] ?? null; reason = ''; reconnects = 0; buffering = false;
  if (!station) { state = 'idle'; emit(); return; }
  const a = takeDeck();
  state = 'connecting'; emit();
  const why = await tryStation(station, my, a);
  if (why === 'stale' || my !== attempt) return;
  if (why === null) {
    letHeldGo();
    state = 'playing';
    note = !skippedLog.length ? '' : skippedLog.length === 1 ? `${skippedLog[0].name} did not play (${skippedLog[0].why}) — playing ${station.name} instead.`
      : `${skippedLog.length} stations did not play (each is marked in the list with its reason) — playing ${station.name}.`;
    skippedLog = [];
    emit();
    if (!counted.has(station.id)) { counted.add(station.id); void R.directory(`/json/url/${station.id}`).catch(() => { /* a courtesy to the directory */ }); }
    return;
  }
  if (why === R.REASON.blocked) { state = 'paused'; reason = ''; note = 'The browser wants a tap before it plays sound — press Play.'; emit(); return; }
  fail(why, auto);
}
let skipped = 0;
function fail(why: string, auto: boolean) {
  if (!station) return;
  const gone = station;
  failed.set(gone.id, why);
  release(both()[live]);
  state = 'failed'; reason = why; buffering = false;
  if (auto && ++skipped < MAX_SKIPS) {
    const j = nextIndex(index);
    if (j >= 0) { skippedLog.push({ name: gone.name, why }); note = `${gone.name} did not play: ${why}. Trying ${list[j].name}…`; emit(); void start(j, true); return; }
    note = skippedLog.length ? `${skippedLog.length + 1} stations did not play, and no other station is left in this list (each is marked with its reason).` : 'No other station is left in this list.';
  } else note = auto ? `${MAX_SKIPS} stations in a row did not play — stopped trying (each is marked in the list with its reason). Press Next to go on.` : '';
  skipped = 0; skippedLog = []; emit();
  releaseLater(); // the deck held for the card goes in a while (Next on the lock screen meanwhile still works)
}
async function reconnect() {
  if (!station) return;
  const s = station, my = ++attempt;
  const a = takeDeck();
  state = 'connecting'; emit();
  const why = await tryStation(s, my, a);
  if (why === 'stale' || my !== attempt) return;
  if (why === null) { letHeldGo(); state = 'playing'; note = ''; emit(); } else fail(R.REASON.stopped, false);
}
const nextIndex = (from: number) => { for (let j = from + 1; j < list.length; j++) if (!failed.has(list[j].id)) return j; return -1; };
const prevIndex = (from: number) => { for (let j = from - 1; j >= 0; j--) if (!failed.has(list[j].id)) return j; return -1; };

// ------------------------------------------------------------------ what the tab (and the small player, the lock screen) ask for
/** play station `i` of `stations` (the list Next and Previous then move in) */
export function play(stations: readonly Station[], i: number) {
  both(); unlock();
  list = [...stations]; skipped = 0; note = ''; skippedLog = [];
  failed.delete(list[i]?.id ?? ''); // asked for by name: tried again
  void start(i, true);
}
/** pause: the player only pauses — the lock screen keeps its card, with Play — and lets the connection go after RELEASE_MS; a station
 *  still connecting is let go at once */
export function pause() {
  if (!decks.length || (state !== 'playing' && state !== 'connecting')) return;
  const connecting = state === 'connecting';
  attempt++; state = 'paused'; note = ''; buffering = false;
  if (connecting) release(decks[live]); else decks[live].pause();
  mark(); releaseLater();
  emit();
}
/** play the station shown again: connected afresh on the other deck, so it is live (the paused one keeps the card until it sounds) */
export function resume() { if (!station) return; both(); unlock(); skipped = 0; skippedLog = []; note = ''; void start(index, false); }
export const toggle = () => (state === 'playing' || state === 'connecting' ? pause() : resume());
export function stop() {
  attempt++;
  clearTimeout(releaseTimer);
  decks.forEach(release); held = -1; mark();
  state = 'idle'; reason = ''; note = ''; buffering = false; skippedLog = []; setSleep(0); emit();
}
export function next() { const j = nextIndex(index); if (j >= 0) { skipped = 0; skippedLog = []; note = ''; void start(j, true); } else { note = 'This is the last station of the list.'; emit(); } }
export function prev() { const j = prevIndex(index); if (j >= 0) { skipped = 0; skippedLog = []; note = ''; void start(j, true); } else { note = 'This is the first station of the list.'; emit(); } }
/** the list changed under the player (a favourite taken off): Next and Previous move in the new one, the station playing stays */
export function relist(stations: readonly Station[]) {
  if (!station) return;
  const i = stations.findIndex((s) => s.id === station!.id);
  if (i >= 0) { list = [...stations]; index = i; emit(); }
}
export function setVolume(v: number) {
  const x = Math.min(1, Math.max(0, v));
  for (const d of both()) d.volume = x;
  // a setting, without a settings file of its own (it goes into the next one): a file at every turn of the knob would be many
  worldradioSettings.setQuietly({ volume: x });
}
/** stop after `min` minutes (0: off) — the sound fades over the last 8 seconds */
export function setSleep(min: number) {
  clearTimeout(sleepTimer); clearInterval(fadeTimer);
  if (fading) for (const d of decks) d.volume = worldradioSettings.get().volume;
  fading = false;
  sleepAt = min > 0 ? Date.now() + min * 60000 : 0;
  if (sleepAt) sleepTimer = window.setTimeout(() => {
    const v0 = worldradioSettings.get().volume, t0 = Date.now();
    both(); fading = true;
    fadeTimer = window.setInterval(() => {
      const f = 1 - (Date.now() - t0) / 8000;
      if (f <= 0) { stop(); note = 'The sleep timer stopped the radio.'; emit(); } else for (const d of decks) d.volume = v0 * f;
    }, 200);
  }, Math.max(0, sleepAt - Date.now() - 8000));
  emit();
}

// ------------------------------------------------------------------ the tab comes and goes
/** World Radio is open: its own player shows the station */
export function entered() { onTab = true; drawMini(); }
/** World Radio is left: the sound plays on in the small player when the owner asked for it, else it stops */
export function left() {
  onTab = false;
  if (!worldradioSettings.get().keep && state !== 'idle') stop();
  drawMini();
}
worldradioSettings.on(() => {
  if (!fading) for (const d of decks) if (Math.abs(d.volume - worldradioSettings.get().volume) > 0.001) d.volume = worldradioSettings.get().volume;
  if (!onTab && !worldradioSettings.get().keep && state !== 'idle') stop(); // switched off on the Settings page while it played on
  drawMini();
});

// ------------------------------------------------------------------ the small player at the foot of every other page
let mini: HTMLElement | null = null;
function drawMini() {
  const show = !onTab && worldradioSettings.get().keep && !!station && (state === 'playing' || state === 'connecting' || state === 'paused');
  document.documentElement.classList.toggle('radio-mini-on', show);
  if (!show) { if (mini) mini.hidden = true; return; }
  if (!mini) {
    mini = h('div', { class: 'radio-mini', role: 'region', 'aria-label': 'World Radio' });
    document.body.append(mini);
  }
  const s = station!, playing = state === 'playing' || state === 'connecting';
  mini.hidden = false;
  mini.replaceChildren(
    h('span', { class: 'radio-letter', style: `--hue:${R.hueOf(s.name)}`, 'aria-hidden': 'true' }, R.letterOf(s.name)),
    h('a', { class: 'radio-mini-name', href: '#/worldradio', title: 'Back to World Radio' }, h('span', { class: 'radio-mini-title' }, s.name),
      h('span', { class: 'radio-mini-state small' }, state === 'connecting' ? 'Connecting…' : state === 'paused' ? 'Paused' : buffering ? 'Waiting for the stream…' : 'Playing — World Radio')),
    button(playing ? 'Pause' : 'Play', () => toggle(), { icon: playing ? 'Pause' : 'Play', small: true, title: playing ? 'Pause the radio' : 'Play the radio' }),
    button('', () => stop(), { icon: 'X', small: true, variant: 'ghost', title: 'Stop the radio' }),
  );
}

// ------------------------------------------------------------------ the lock screen, the media keys (Media Session)
let handlers = false;
function session() {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
  if (!ms) return;
  if (!handlers) {
    handlers = true;
    const set = (a: MediaSessionAction, f: () => void) => { try { ms.setActionHandler(a, f); } catch { /* not offered here */ } };
    set('play', () => resume()); set('pause', () => pause()); set('stop', () => stop());
    set('nexttrack', () => next()); set('previoustrack', () => prev());
  }
  if (!station || state === 'idle') { ms.playbackState = 'none'; ms.metadata = null; return; }
  ms.playbackState = state === 'paused' || state === 'failed' ? 'paused' : 'playing';
  const s = station;
  if (ms.metadata?.title !== s.name) {
    try { ms.metadata = new MediaMetadata({ title: s.name, artist: [s.country, s.lang].filter(Boolean).join(' · ') || 'World Radio', album: 'World Radio — SuperUtils', artwork: [{ src: art(s.name), sizes: '256x256', type: 'image/png' }] }); } catch { /* an old browser */ }
  }
}
/** the station's letter in its circle, as a picture for the lock screen (the station's own logo would come from its server) */
function art(name: string): string {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = `hsl(${R.hueOf(name)} 55% 42%)`; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fff'; g.font = '600 140px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(R.letterOf(name), 128, 138);
    return c.toDataURL('image/png');
  } catch { return ''; }
}
