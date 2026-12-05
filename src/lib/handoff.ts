// Something handed from one tab to another in the same visit — the Newspaper Clipper's "Read aloud" gives its text to the
// Text-to-Speech tab; Articles → Kindle gives its EPUB to the EPUB Reader. In memory only (a module's variable): nothing
// is stored, and it is gone once taken or when the page is closed (CLAUDE.md §1: nothing is saved between visits).
const box = new Map<string, unknown>();
/** Leave a text (or a file) for a tab (`key`: its id). */
export const give = (key: string, value: string | File) => { box.set(key, value); };
/** What was left for a tab, taken (a second call gives nothing). */
export const take = <T = string>(key: string): T | undefined => { const t = box.get(key) as T | undefined; box.delete(key); return t; };

/**
 * Something handed to a tab opened in a NEW browser tab of the site (PDF Library Search opens a book in the EPUB Reader
 * there, so that its own index stays): the giving tab keeps the value and answers the new tab's request over a
 * BroadcastChannel (same origin; a File goes as it is — nothing is stored). `offer` gives the token the new tab's address
 * carries (`#/ebook?take=<token>`); the offers end with `withdraw` (the giving tab left).
 */
const offers = new Map<string, unknown>();
let channel: BroadcastChannel | null = null;
const CH = 'superutils-handoff';
export function offer(value: unknown): string {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('');
  offers.set(token, value);
  if (!channel && typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel(CH);
    channel.onmessage = (e) => { const t = e.data?.want; if (typeof t === 'string' && offers.has(t)) channel!.postMessage({ token: t, value: offers.get(t) }); };
  }
  return token;
}
export function withdraw() { offers.clear(); channel?.close(); channel = null; }
/** What another tab offered under `token` (undefined when no tab answers within `ms`: it was closed or left). */
export function claim<T>(token: string, ms = 4000): Promise<T | undefined> {
  if (typeof BroadcastChannel !== 'function') return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const ch = new BroadcastChannel(CH);
    const done = (v: T | undefined) => { clearTimeout(timer); ch.close(); resolve(v); };
    const timer = setTimeout(() => done(undefined), ms);
    ch.onmessage = (e) => { if (e.data?.token === token) done(e.data.value as T); };
    ch.postMessage({ want: token });
  });
}
