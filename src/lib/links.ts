// The link checker's glue (no DOM), shared by Scam & QR Check (potentials #83) and Clean Link (#101): the shape of the engine's
// answers and what the pages need around them. The checks are devcore-links.wasm's (wasm/devcore/src/links.rs — the site a link
// really goes to by the Public Suffix List, the brand it is or imitates by UTS #39's look-alike letters, ClearURLs' rules,
// Amazon's and Flipkart's product addresses, the wording of scam messages; CLAUDE.md §3 "Scam & QR Check", "Clean Link").
import { devcore, type Devcore } from '../wasm/devcore';

export type Level = 'danger' | 'warn' | 'good' | 'info';
export type Verdict = 'danger' | 'warn' | 'good' | 'none';
export interface Sign { level: Level; id: string; text: string }
export interface Removed { place: 'query' | 'fragment' | 'path'; key: string; value: string; what: string | null; rule: string; by: string }
export interface Clean { url: string; changed: boolean; blocked: boolean; blockedBy: string | null; via: Array<{ provider: string; to: string }>; removed: Removed[]; product: string | null; input?: string; notes?: Sign[] }
export interface Brand { name: string; short: string; domain: string; open?: string | null; how?: 'letters' | 'front' | 'typo' | 'name' | 'path' }
export interface Link {
  input: string; url: string; kind: 'web' | 'upi' | 'tel' | 'mailto' | 'script' | 'intent' | 'other' | 'bad'; verdict: Verdict; signs: Sign[];
  host?: string; hostUnicode?: string; site?: string; siteUnicode?: string; suffix?: string; sub?: string; scheme?: string;
  brand?: Brand | null; imitates?: Brand | null; clean?: Clean; leadsTo?: Link; short?: string; service?: { suffix: string; name: string | null; operator: string };
  upi?: { pa: string; pn: string; am: string; cu: string; tn: string; mc: string; what: string; handle: string | null }; number?: string; app?: string | null;
}
export interface Item { kind: 'link' | 'email' | 'upi' | 'phone' | 'words'; text: string; start: number; end: number; link?: number; id?: string }
export interface Scan {
  verdict: 'danger' | 'warn' | 'none'; together: boolean; items: Item[]; links: Link[];
  words: Array<{ id: string; level: Level; text: string; said: string }>; signs: Sign[];
  phones: Array<{ text: string; code: string; country: string; abroad: boolean; tollFree: boolean }>; upis: Array<{ id: string; handle: string | null }>;
}

/** the engine, fetched with the first text (dropped when the tab is left) */
export const linkEngine = (): Promise<Devcore> => devcore('links');

/** Text the engine can take: a lone half of a surrogate pair (broken text pasted) becomes U+FFFD — one UTF-16 unit for one, so the
 *  engine's spans stay the page's own string indices. */
export function wellFormed(s: string): string {
  const f = (s as any).toWellFormed;
  return typeof f === 'function' ? f.call(s) : s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�');
}

/** at most this much text is checked (a long paste is cut, and said) */
export const MAX_TEXT = 20000;

/** A message, a link or a UPI ID, as the engine reads it. */
export const scanText = (d: Devcore, text: string): Scan => d.json<Scan>('links:scan', { text: wellFormed(text.slice(0, MAX_TEXT)) });
/** One link (a QR code's text, a link pasted alone). */
export const analyseLink = (d: Devcore, url: string): Link => d.json<Link>('links:analyse', { url: wellFormed(url) });

/** what the verdict is called, and its tone */
export const VERDICT_WORDS: Record<string, { title: string; tone: 'err' | 'warn' | 'ok' | 'info' }> = {
  danger: { title: 'Looks like a scam', tone: 'err' },
  warn: { title: 'Be careful', tone: 'warn' },
  good: { title: 'This is the real site', tone: 'ok' },
  none: { title: 'No sign of a scam found', tone: 'info' },
};

/** ClearURLs' provider, as people know it: "google" → Google, "amazon search" → Amazon search, "imdb.com" → imdb.com */
const PROVIDERS: Record<string, string> = {
  google: 'Google', googlesyndication: 'Google Ads', doubleclick: 'Google Ads (DoubleClick)', googleadservices: 'Google Ads', adsensecustomsearchads: 'Google AdSense',
  youtube: 'YouTube', youtube_pagead: 'YouTube ads', youtube_apiads: 'YouTube ads', facebook: 'Facebook', instagram: 'Instagram', twitter: 'X (Twitter)', x: 'X (Twitter)',
  reddit: 'Reddit', netflix: 'Netflix', bing: 'Bing', msn: 'MSN', amazon: 'Amazon', 'amazon search': 'Amazon search', 'fls-na.amazon': 'Amazon', 'amazon-adsystem': 'Amazon ads',
  flipkart: 'Flipkart', aliexpress: 'AliExpress', alibaba: 'Alibaba', ebay: 'eBay', twitch: 'Twitch', yandex: 'Yandex', duckduckgo: 'DuckDuckGo', shopee: 'Shopee',
  lazada: 'Lazada', mercadolibre: 'Mercado Libre', bbc: 'BBC', airbnb: 'Airbnb', quizlet: 'Quizlet', weibo: 'Weibo', nikkei: 'Nikkei', sohu: 'Sohu', indeed: 'Indeed',
  techcrunch: 'TechCrunch', vivaldi: 'Vivaldi', cnet: 'CNET', steampowered: 'Steam', steamcommunity: 'Steam', globalRules: 'every site',
};
export function providerName(p: string): string {
  return PROVIDERS[p] ?? (p.includes('.') ? p : p.charAt(0).toUpperCase() + p.slice(1));
}
/** "for amazon" → "for Amazon" (a removal's rule, as the engine names it) */
export const ruleName = (by: string): string => by.replace(/^for (?!every site$)(.+)$/, (_, p: string) => `for ${providerName(p)}`);

/** A text with each link replaced by its clean form (Clean Link's "the message with clean links") — spans in UTF-16 units. */
export function replaceLinks(text: string, items: Item[], links: Link[]): string {
  let out = '', at = 0;
  for (const it of items) {
    if (it.kind !== 'link' || it.link === undefined) continue;
    const l = links[it.link], c = l?.clean;
    if (!c || !c.changed || it.start < at) continue;
    out += text.slice(at, it.start) + c.url;
    at = it.end;
  }
  return out + text.slice(at);
}

/** "₹4,999" from a UPI link's am= (an amount as people read it, Indian grouping) */
export function rupees(am: string, cu = 'INR'): string {
  const n = Number(am);
  if (!am || !Number.isFinite(n)) return '';
  const s = n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return !cu || cu.toUpperCase() === 'INR' ? `₹${s}` : `${s} ${cu}`;
}

/** Examples to try: made up, the way such messages are written (the brands' real sites stand beside the fakes). */
export const SCAM_EXAMPLES: Array<[string, string]> = [
  ['A KYC scam', 'Dear Customer, your SBI account will be blocked today. Update your PAN immediately: https://sbi-kyc-update.in/login'],
  ['Electricity', 'Dear Consumer, your electricity power will be disconnected tonight at 9.30 pm because your previous month bill was not updated. Please contact our officer 9876543210 immediately.'],
  ['A “refund” QR', 'upi://pay?pa=refund.desk@ybl&pn=SBI%20Refund&am=4999&cu=INR&tn=Refund%20of%20extra%20charge'],
  ['A look-alike', 'Your parcel is held at the depot. Pay ₹25 to release it: https://indiapost.gov.in-track.cc/pay'],
  ['A real bank SMS', '482913 is your OTP for login to HDFC Bank NetBanking. Do not share it with anyone. -HDFC Bank'],
];
export const CLEAN_EXAMPLES: Array<[string, string]> = [
  ['Amazon', 'https://www.amazon.in/Apple-iPhone-15-128-GB/dp/B0CHX1W1XY/ref=sr_1_1?crid=2X3&keywords=iphone+15&qid=1732790000&sprefix=iphone%2Caps%2C312&sr=8-1'],
  ['Flipkart', 'https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4?pid=MOBGTAGPTB3VS24W&lid=LSTMOBGTAGPTB3VS24WKFODHL&marketplace=FLIPKART&q=iphone&store=tyy%2F4io&otracker=search'],
  ['YouTube', 'https://youtu.be/dQw4w9WgXcQ?si=EyQ4dWx9kLm2&t=42'],
  ['Instagram', 'https://www.instagram.com/reel/C2xyzAbC/?igsh=MTZ3bXlqZ2l6YQ=='],
  ['A Google link', 'https://www.google.com/url?sa=t&source=web&url=https%3A%2F%2Fwww.example.org%2Fnews%3Futm_source%3Dgoogle&usg=AOvVaw0'],
];
