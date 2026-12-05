// Family Emergency Card (potentials #90; the owner's row: "a wallet card (85.6 × 54 mm) and a bag sticker with blood group, allergies,
// medicines and emergency numbers, as text and a QR any phone reads offline → printable PDF; 'Save details / Load details' as a file of
// your own, like the GST Invoice"). Each person of a family: a fold-over wallet card (front and back), stickers on a standard sheet of
// labels, a picture for the phone's lock screen. The pages are src/lib/ice.ts's vectors: the preview draws them on a canvas, Save writes
// the same with MuPDF (a PDF) or a canvas (the picture). The QR codes are zint's (zxing-wasm, the QR Generator's engine), in UTF-8.
// Nothing leaves the device; nothing is stored — Save details keeps a file of one's own.
import { h, card, note, actions, errMsg, select, segmented, field, input, textarea, toggle, button, toast, pickFiles, downloadBlob, saveButtons, ic, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import { isMobile } from '../platform';
import * as I from '../lib/ice';
import * as L from '../lib/labels';
import { paintPage, pagesPdf, type Page } from '../lib/vecpage';
import { loadNotoBytes, loadNotoFace, NOTO_FAMILY } from '../lib/notofont';
import './emergency.css';

type Make = 'card' | 'sticker' | 'lock';
const US = /^en-(US|CA|PH)|^es-(MX|US)/i.test(navigator.language || '');
/** this phone's screen, held upright, in its own pixels (phones only) */
const thisPhone = (): I.Phone | null => {
  if (!isMobile) return null;
  const dpr = window.devicePixelRatio || 1, a = Math.round(screen.width * dpr), b = Math.round(screen.height * dpr);
  const w = Math.min(a, b), hh = Math.max(a, b);
  return w >= 320 && hh >= 480 ? { id: 'this', name: `This phone, ${w} × ${hh}`, w, h: hh } : null;
};
/** kept while the page is open */
const kept = {
  people: [I.emptyPerson()] as I.Person[],
  sel: 0,
  off: new WeakSet<I.Person>(), // left out of what is made
  removed: null as null | { p: I.Person; at: number },
  make: 'card' as Make,
  paper: (US ? 'letter' : 'a4') as 'a4' | 'letter',
  copies: 1, qr: true,
  sheetId: US ? '5163' : 'l7173', stickers: 2, start: 0, stName: true, stQr: true, outline: false,
  lockWho: 0, phone: isMobile ? 'this' : 'p1080', lockQr: true,
  pageNo: 0, zoom: 'page' as 'page' | 'close', edges: true,
};
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const bump = (el: HTMLElement, k: string) => { el.dataset[k] = String(+(el.dataset[k] || 0) + 1); };
const named = (p: I.Person) => !!p.name.trim();
/** nothing typed for this person (the QR text holds only its heading and an empty name) */
const blank = (p: I.Person) => !named(p) && I.qrText(p, '', { address: true }).split('\n').length <= 2;

// ---------------------------------------------------------------- the QR codes: zint (zxing-wasm), fetched with the first details
let zxReady: Promise<typeof import('zxing-wasm/full')> | null = null;
const zx = () => (zxReady ||= Promise.all([import('zxing-wasm/full'), import('zxing-wasm/full/zxing_full.wasm?url')]).then(async ([z, u]) => {
  await z.prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? u.default : prefix + p) }, fireImmediately: true });
  return z;
}).catch((e) => { zxReady = null; throw e; }));
const codes = new Map<string, L.Code | Error>();
/** the codes of these texts, each made once (a text too long for a QR code: its reason) */
async function makeCodes(texts: string[], alive: () => boolean) {
  const want = new Set(texts);
  if (codes.size > 120) for (const k of [...codes.keys()]) if (!want.has(k)) codes.delete(k); // typing makes a code a pause: keep the cache small
  const todo = [...want].filter((t) => !codes.has(t));
  if (!todo.length) return;
  const z = await zx();
  for (const t of todo) {
    if (!alive()) return;
    const r = await z.writeBarcode(t, { format: 'QRCode', scale: 1, ecLevel: 'M', options: L.utf8Opts(t) } as any);
    codes.set(t, r.error ? new Error(/too long|capacity|exceed|too big|data too/i.test(r.error) ? 'too much for one QR code' : r.error) : L.codeFromSvg(r.svg));
  }
}

export const mount: Mount = (root) => {
  let alive = true, built: (I.Built & { example?: boolean; size?: { w: number; h: number } }) | null = null, err = '', drawSeq = 0, buildSeq = 0;
  const today = () => I.todayIso();
  const person = () => kept.people[Math.min(kept.sel, kept.people.length - 1)];

  // ---------------------------------------------------------------- the people
  const chips = h('div', { class: 'ic-people', role: 'group', 'aria-label': 'People' });
  const removedBox = h('div');
  const renderChips = () => {
    chips.replaceChildren(...kept.people.map((p, i) => h('button', {
      type: 'button', class: ['btn', 'btn-secondary', 'btn-sm', 'ic-person', i === kept.sel && 'on'], 'aria-pressed': String(i === kept.sel),
      onclick: () => { kept.sel = i; renderChips(); renderForm(); },
    }, p.name.trim() || `Person ${i + 1}`)),
    ...(kept.people.length < I.MAX_PEOPLE ? [button('Add a person', () => {
      kept.people.push(I.nextPerson(person())); kept.sel = kept.people.length - 1; renderChips(); renderForm(); renderMake(); update();
      (form.querySelector('input') as HTMLInputElement | null)?.focus();
    }, { icon: 'UserPlus', small: true, variant: 'ghost', title: 'A new person: the contacts, the doctor, the insurance and the address are copied from the one shown' })] : []));
    removedBox.replaceChildren(...(kept.removed ? [h('div', { class: 'note note-info ic-removed', role: 'status' },
      h('span', null, `${kept.removed.p.name.trim() || 'A person'} removed.`),
      button(`Bring back ${kept.removed.p.name.trim() || 'the person'}`, () => {
        const r = kept.removed!; kept.removed = null;
        if (kept.people.length === 1 && blank(kept.people[0])) kept.people = []; // the empty person put in place of the last one removed
        kept.people.splice(Math.min(r.at, kept.people.length), 0, r.p); kept.sel = Math.min(r.at, kept.people.length - 1);
        renderChips(); renderForm(); renderMake(); update();
      }, { icon: 'Undo2', small: true, variant: 'ghost' }))] : []));
  };

  // ---------------------------------------------------------------- one person's details
  const form = h('div', { class: 'stack ic-form' });
  const renderForm = () => {
    const p = person();
    const txt = (label: string, key: keyof I.Person, o: { ph?: string; type?: string; max?: number; hint?: string; auto?: string } = {}) => {
      const el = input({ type: o.type || 'text', value: p[key] as string, placeholder: o.ph, attrs: { maxlength: o.max || 200, autocomplete: o.auto || 'off' }, onInput: (v) => {
        (p as any)[key] = v; if (key === 'name') { renderChips(); renderFor(); } update(true);
      } });
      if (o.type === 'tel') el.inputMode = 'tel';
      return field(label, el, o.hint);
    };
    const area = (label: string, key: keyof I.Person, ph: string, hint?: string) => {
      const el = textarea({ value: p[key] as string, rows: 2, placeholder: ph, onInput: (v) => { (p as any)[key] = v; update(true); } });
      el.maxLength = I.MAX_FIELD; el.setAttribute('spellcheck', 'true');
      return field(label, el, hint);
    };
    const dob = input({ type: 'date', value: p.dob, attrs: { max: today(), min: '1900-01-01' }, onInput: (v) => { p.dob = v; update(true); } });
    const contacts = h('div', { class: 'stack ic-contacts' });
    const renderContacts = () => {
      contacts.replaceChildren(...p.contacts.map((c, i) => {
        const one = (label: string, key: keyof I.Contact, o: { ph: string; type?: string; max: number }) => {
          const el = input({ type: o.type || 'text', value: c[key], placeholder: o.ph, attrs: { maxlength: o.max, autocomplete: 'off', 'aria-label': `Contact ${i + 1}: ${label}` }, onInput: (v) => { c[key] = v; update(true); } });
          if (o.type === 'tel') el.inputMode = 'tel';
          return field(label, el);
        };
        return h('div', { class: 'ic-contact' },
          h('div', { class: 'ic-contact-head' }, h('span', { class: 'ic-contact-n' }, `Contact ${i + 1}`),
            p.contacts.length > 1 ? button('Remove', () => { p.contacts.splice(i, 1); renderContacts(); update(); }, { small: true, variant: 'ghost', icon: 'X', title: `Remove contact ${i + 1}` }) : null),
          h('div', { class: 'ic-grid' }, one('Name', 'name', { ph: 'Rahul Iyer', max: 200 }), one('Relationship', 'rel', { ph: 'husband, mother, neighbour', max: 80 }),
            one('Phone', 'phone', { ph: '+91 98450 12345', type: 'tel', max: 80 })));
      }), ...(p.contacts.length < I.MAX_CONTACTS ? [button('Add a contact', () => { p.contacts.push(I.emptyContact()); renderContacts(); (contacts.querySelectorAll('input')[p.contacts.length * 3 - 3] as HTMLInputElement | undefined)?.focus(); }, { small: true, variant: 'ghost', icon: 'Plus' })] : []));
    };
    renderContacts();
    form.replaceChildren(
      h('div', { class: 'ic-grid' },
        txt('Name', 'name', { ph: 'Ananya Iyer', max: 200 }),
        field('Date of birth', dob),
        field('Blood group', select<string>(I.BLOOD.map(([id, shown, words]) => [id, id ? `${shown}${words && id !== 'Oh' ? ` (${words})` : id === 'Oh' ? ' — Bombay blood group (hh)' : ''}` : 'Not known'] as [string, string]), p.blood, (v) => { p.blood = v; update(); }, 'Blood group')),
        txt('Weight', 'weight', { ph: '58 kg', max: 40, hint: 'Doctors give a child medicine by weight.' })),
      area('Allergies and reactions', 'allergies', 'Penicillin (rash); peanuts — or “No known allergies”', 'A line or a semicolon between them. On the front, in red.'),
      area('Medical conditions', 'conditions', 'Asthma; type 1 diabetes'),
      area('Medicines', 'medicines', 'Salbutamol inhaler, as needed'),
      area('Medical notes', 'notes', 'A pacemaker; contact lenses; pregnant — what a doctor should know'),
      h('div', { class: 'ic-grid' },
        field('Organ donor', segmented<'' | 'yes' | 'no'>([['', 'Not said'], ['yes', 'Yes'], ['no', 'No']], p.donor, (v) => { p.donor = v; update(); })),
        txt('Languages spoken', 'languages', { ph: 'English, Hindi, Tamil', max: 200 })),
      h('div', { class: 'ic-sub' }, h('h3', null, 'Emergency contacts'), contacts),
      h('div', { class: 'ic-sub' }, h('h3', null, 'Doctor and health insurance'),
        h('div', { class: 'ic-grid' }, txt('Doctor', 'doctor', { ph: 'Dr. S. Rao' }), txt('Doctor\'s phone', 'doctorPhone', { ph: '+91 80 4112 3456', type: 'tel', max: 80 }),
          txt('Insurer', 'insurer', { ph: 'Star Health' }), txt('Policy or card number', 'policy', { ph: '1234/5678', max: 120 }),
          txt('Insurer\'s helpline', 'insPhone', { ph: '1800 425 2255', type: 'tel', max: 80 }))),
      area('Address', 'address', '12, 4th Cross, Indiranagar, Bengaluru 560038', 'On the wallet card and in its QR code only — never on the stickers or the lock screen, which strangers see.'),
      h('div', { class: 'row ic-remove' }, button(`Remove ${p.name.trim() || `person ${kept.sel + 1}`}`, () => {
        const at = kept.people.indexOf(p);
        kept.people.splice(at, 1);
        kept.removed = { p, at };
        if (!kept.people.length) kept.people.push(I.emptyPerson());
        kept.sel = Math.max(0, Math.min(at, kept.people.length - 1));
        renderChips(); renderForm(); renderMake(); update();
      }, { small: true, variant: 'ghost', icon: 'UserMinus' })));
  };

  // ---------------------------------------------------------------- what is made
  const makeBox = h('div', { class: 'stack' });
  const renderMake = () => {
    const f: HTMLElement[] = [field('Make', segmented<Make>([['card', 'Wallet cards'], ['sticker', 'Stickers'], ['lock', 'Lock screen picture']], kept.make, (v) => {
      kept.make = v; kept.pageNo = 0; renderMake(); showSaves(); update();
    }))];
    f.push(forBox); renderFor();
    const paper = () => field('Paper', segmented<'a4' | 'letter'>([['a4', 'A4'], ['letter', 'US Letter']], kept.paper, (v) => {
      kept.paper = v;
      if (!I.STICKER_SHEETS.some((s) => s.id === kept.sheetId && s.page === v)) kept.sheetId = (I.STICKER_SHEETS.find((s) => s.page === v && /^(l7173|5163)$/.test(s.id)) || I.STICKER_SHEETS.find((s) => s.page === v))!.id;
      kept.start = 0; renderMake(); update();
    }));
    const num = (label: string, key: 'copies' | 'stickers' | 'start', min: number, max: number, hint: string, shift = 0) => {
      const el = input({ type: 'number', value: kept[key] + shift, min, max, step: 1, attrs: { 'aria-label': label }, onInput: (v, inp) => {
        const k = Math.round(+v), ok = v !== '' && Number.isFinite(k) && k >= min && k <= max;
        inp.setCustomValidity(ok ? '' : `From ${min} to ${max}.`); if (ok) { kept[key] = k - shift; update(); }
      } });
      if (key === 'start') el.dataset.start = '';
      return field(label, el, hint);
    };
    if (kept.make === 'card') {
      f.push(h('div', { class: 'ic-grid' }, paper(), num('Copies of each card', 'copies', 1, 20, 'Four cards a page.')),
        toggle('A QR code on the back with all the details', kept.qr, (v) => { kept.qr = v; update(); }),
        note('Print at 100 % (“Actual size”), cut each card out along its grey line, fold it in the middle (the printed sides out), glue the halves together and laminate it — or keep it in a card sleeve. It is the size of a bank card.', 'info'));
    } else if (kept.make === 'sticker') {
      const list = I.STICKER_SHEETS.filter((s) => s.page === kept.paper);
      if (!list.some((s) => s.id === kept.sheetId)) kept.sheetId = list[0].id;
      const sheet = L.sheetById(kept.sheetId)!, per = L.perSheet(sheet);
      kept.start = Math.min(kept.start, per - 1);
      f.push(paper(),
        field('Sheet of labels', select<string>(list.map((s) => [s.id, `${s.name} — ${s.check ? 'the size of ' : ''}${L.mainCode(s)}`] as [string, string]), kept.sheetId, (v) => { kept.sheetId = v; kept.start = 0; renderMake(); update(); }, 'Sheet of labels'),
          'The label tab\'s sheets large enough for the details. Other makers\' sheets of a listed size are made to the same layout.'),
        h('div', { class: 'ic-grid' }, num('Stickers of each person', 'stickers', 1, per * 4, `${per} a sheet.`), num('Start at label', 'start', 1, per, `A sheet with labels used: 1 is the top left, ${per} the bottom right — or click a label on the preview.`, 1)),
        toggle('The name on the stickers', kept.stName, (v) => { kept.stName = v; update(); }),
        h('p', { class: 'muted small' }, 'A child’s name on the outside of a school bag can be read by strangers: switch the name off (it is left out of the QR code too), or put the sticker inside the bag. The address is never on a sticker.'),
        toggle('A QR code with the details (not the address)', kept.stQr, (v) => { kept.stQr = v; update(); }),
        toggle('Outlines of the labels (for a test print on plain paper)', kept.outline, (v) => { kept.outline = v; update(); }));
      if (sheet.check) f.push(note(sheet.check, 'warn'));
    } else {
      const who = kept.people.map((p, i) => [String(i), p.name.trim() || `Person ${i + 1}`] as [string, string]);
      kept.lockWho = Math.min(kept.lockWho, kept.people.length - 1);
      const tp = thisPhone(), phones = [...(tp ? [tp] : []), ...I.PHONES];
      if (!phones.some((x) => x.id === kept.phone)) kept.phone = phones[0].id;
      f.push(h('div', { class: 'ic-grid' },
        field('Whose', select<string>(who, String(kept.lockWho), (v) => { kept.lockWho = +v; update(); }, 'Whose')),
        field('The phone\'s screen', select<string>(phones.map((x) => [x.id, x.name] as [string, string]), kept.phone, (v) => { kept.phone = v; update(); }, 'The phone\'s screen'))),
        toggle('A QR code with all the details (not the address)', kept.lockQr, (v) => { kept.lockQr = v; update(); }),
        note('Set it as the lock screen: on an iPhone open it in Photos, tap Share → Use as Wallpaper; on Android open it in Photos or Gallery → Use as → Wallpaper → Lock screen. The details sit below the clock and above the shortcuts. Phones have a medical ID of their own too (iPhone: Health → Medical ID; Android: Settings → Safety & emergency) — fill it in as well.', 'info'));
    }
    makeBox.replaceChildren(...f);
  };
  /** whose cards or stickers are made: a chip a named person (two people and more) — follows the names as they are typed */
  const forBox = h('div');
  const renderFor = () => {
    const people = kept.people.filter(named);
    forBox.replaceChildren(...(kept.make !== 'lock' && people.length > 1 ? [field('For', h('div', { class: 'ic-people' }, ...people.map((p) => h('button', {
      type: 'button', class: ['btn', 'btn-secondary', 'btn-sm', 'ic-person', !kept.off.has(p) && 'on'], 'aria-pressed': String(!kept.off.has(p)),
      onclick: (e: MouseEvent) => { if (kept.off.has(p)) kept.off.delete(p); else kept.off.add(p); const b = e.currentTarget as HTMLElement; b.classList.toggle('on', !kept.off.has(p)); b.setAttribute('aria-pressed', String(!kept.off.has(p))); update(); },
    }, p.name.trim()))))] : []));
  };
  const phoneOf = () => [...(thisPhone() ? [thisPhone()!] : []), ...I.PHONES].find((x) => x.id === kept.phone) || I.PHONES[0];

  // ---------------------------------------------------------------- the preview
  const canvas = h('canvas', { class: 'ic-canvas', role: 'img', 'aria-label': 'Preview' }) as HTMLCanvasElement; // named before the first drawing (axe found it nameless while the font loaded)
  const scroller = h('div', { class: 'ic-scroll' }, h('div', { class: 'ic-paper' }, canvas));
  const pageLine = h('span', { class: 'ic-pageno', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'btn btn-secondary btn-small ic-nav', 'aria-label': 'Previous page', onclick: () => { kept.pageNo--; draw(); } }, ic('ChevronLeft'));
  const next = h('button', { type: 'button', class: 'btn btn-secondary btn-small ic-nav', 'aria-label': 'Next page', onclick: () => { kept.pageNo++; draw(); } }, ic('ChevronRight'));
  const zoomBox = h('div', { class: 'ic-zoom' });
  const exPill = h('span', { class: 'ic-ex', hidden: true }, 'Example');
  const renderZoom = () => zoomBox.replaceChildren(segmented<'page' | 'close'>([['page', kept.make === 'card' ? 'The cards' : 'Whole page'], ['close', 'Close up']], kept.zoom, (v) => { kept.zoom = v; draw(); }));
  const info = h('div', { class: 'ic-info muted small', role: 'status' });
  const said = h('div', { class: 'stack ic-said' });
  const done = h('div', { class: 'ic-done', role: 'status', 'aria-live': 'polite' });
  const printNote = note('Print at 100 % — in the print window choose “Actual size” (or scale 100 %), not “Fit to page”.', 'info');
  const pdfSaves = saveButtons(async () => {
    const b = built;
    if (!b?.pages.length || b.example) throw new Error(err || 'Type a name first.');
    const { mupdf } = await import('../lib/pdf');
    const m = await mupdf(), words = b.pages.some((p) => p.words.length);
    const bytes = pagesPdf(m, b.pages, { title: b.title, creator: 'SuperUtils Family Emergency Card', fonts: words ? await loadNotoBytes() : undefined });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    done.replaceChildren(note(`${b.file} — ${plural(b.pages.length, 'page')}, ${kb(blob.size)}.`, 'ok'));
    bump(root, 'saved');
    return blob;
  }, () => built?.file || 'emergency-cards.pdf', 'Save PDF');
  const picSaves = saveButtons(async () => {
    const b = built;
    if (!b?.pages.length || b.example || !b.size) throw new Error(err || 'Type a name first.');
    await loadNotoFace().catch(() => undefined);
    const c = document.createElement('canvas');
    c.width = b.size.w; c.height = b.size.h;
    paintPage(c.getContext('2d')!, b.pages[0], b.size.w / 100, NOTO_FAMILY);
    const blob = await new Promise<Blob>((res, rej) => c.toBlob((x) => (x ? res(x) : rej(new Error('The picture could not be made.'))), 'image/png'));
    done.replaceChildren(note(`${b.file} — ${b.size.w} × ${b.size.h} px, ${kb(blob.size)}.`, 'ok'));
    bump(root, 'saved');
    return blob;
  }, () => built?.file || 'emergency-lock-screen.png', 'Save picture');
  [...pdfSaves, ...picSaves].forEach((b) => b.setAttribute('data-save', ''));
  const saveBar = actions(...pdfSaves, ...picSaves);
  const showSaves = () => {
    const lock = kept.make === 'lock';
    pdfSaves.forEach((b) => { b.hidden = lock; }); picSaves.forEach((b) => { b.hidden = !lock; });
    printNote.hidden = lock; zoomBox.hidden = lock;
    renderZoom();
  };
  const edges = toggle('Show where the labels are (on the preview only)', kept.edges, (v) => { kept.edges = v; draw(); });

  const draw = () => {
    const seq = ++drawSeq;
    const b = built?.pages.length ? built : null;
    canvas.hidden = !b;
    edges.hidden = kept.make !== 'sticker';
    if (!b) { pageLine.textContent = ''; prev.disabled = next.disabled = true; bump(root, 'drawn'); return; }
    kept.pageNo = Math.max(0, Math.min(b.pages.length - 1, kept.pageNo));
    const pg = b.pages[kept.pageNo];
    prev.disabled = kept.pageNo === 0; next.disabled = kept.pageNo >= b.pages.length - 1;
    prev.hidden = next.hidden = pageLine.hidden = kept.make === 'lock';
    pageLine.textContent = `Page ${kept.pageNo + 1} of ${b.pages.length}`;
    exPill.hidden = !b.example;
    const go = () => {
      if (!alive || seq !== drawSeq) return;
      const lock = kept.make === 'lock', close = !lock && kept.zoom === 'close';
      // wallet cards: their part of the page (the rest is blank paper and a line of instructions); else the whole page
      const [ax, ay, aw, ah] = kept.make === 'card' && b.areas?.[kept.pageNo] || [0, 0, pg.w, pg.h];
      const cs = getComputedStyle(scroller), avail = scroller.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const navh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navh')) || 0;
      const tall = matchMedia('(min-width: 1000px)').matches ? Math.max(300, window.innerHeight - navh - 240) * (aw / ah) : Infinity;
      const cssW = lock ? Math.floor(Math.max(140, Math.min(avail > 0 ? avail : 300, 300, tall * 1.25)))
        : close ? aw * (kept.make === 'card' ? 6 : 4) : Math.floor(Math.max(120, Math.min(avail > 0 ? avail : 480, kept.make === 'card' ? 900 : isMobile ? 640 : 560, tall)));
      const s = cssW / aw, dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.style.width = `${cssW}px`; canvas.style.height = `${ah * s}px`;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(ah * s * dpr);
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, -ax * s * dpr, -ay * s * dpr);
      paintPage(ctx, pg, s, NOTO_FAMILY);
      if (kept.make === 'sticker' && kept.edges && !b.example) overlay(ctx, s, kept.pageNo === 0 ? kept.start : 0);
      scroller.classList.toggle('close', close);
      canvas.style.cursor = kept.make === 'sticker' && !b.example ? 'pointer' : 'default';
      canvas.setAttribute('aria-label', `${b.example ? 'An example: ' : ''}preview of ${lock ? 'the picture' : `page ${kept.pageNo + 1} of ${b.pages.length}`}: ${b.title}`);
      canvas.dataset.page = String(kept.pageNo); canvas.dataset.scale = String(s * dpr); canvas.dataset.css = String(s);
      canvas.dataset.area = [ax, ay, aw, ah].map((v) => +v.toFixed(3)).join(',');
      bump(root, 'drawn');
    };
    if (pg.words.length) loadNotoFace().then(go, go); else go();
  };
  /** the labels' edges (light blue) and the labels already used — the preview only, never in the PDF */
  const overlay = (ctx: CanvasRenderingContext2D, s: number, used: number) => {
    const sh = L.sheetById(kept.sheetId);
    if (!sh) return;
    ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(37, 99, 235, .45)';
    L.labelBoxes(sh).forEach(([x, y, w, hh], i) => {
      ctx.beginPath(); ctx.rect(x * s, y * s, w * s, hh * s);
      if (i < used) {
        ctx.fillStyle = 'rgba(100, 116, 139, .22)'; ctx.fill();
        ctx.fillStyle = 'rgba(51, 65, 85, .75)'; ctx.font = `${Math.max(9, Math.min(14, hh * s * 0.28))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('used', (x + w / 2) * s, (y + hh / 2) * s);
      }
      ctx.stroke();
    });
    ctx.restore();
  };
  canvas.addEventListener('click', (e) => { // a click on a label of the first page: start there (the box above is the control for keys)
    if (kept.make !== 'sticker' || kept.pageNo !== 0 || !built || built.example) return;
    const k = +(canvas.dataset.css || 0), r = canvas.getBoundingClientRect(), sh = L.sheetById(kept.sheetId);
    if (!k || !sh) return;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const i = L.labelBoxes(sh).findIndex(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh);
    if (i < 0) return;
    kept.start = i; renderMake(); update();
  });

  let raf = 0, typing = 0;
  const update = (typed = false) => {
    cancelAnimationFrame(raf); clearTimeout(typing);
    const run = () => { raf = requestAnimationFrame(() => { void rebuild(); }); };
    if (typed) typing = window.setTimeout(run, 200); else run();
  };
  const rebuild = async () => {
    if (!alive) return;
    const my = ++buildSeq, day = today();
    done.replaceChildren();
    try {
      if (kept.make === 'lock') {
        const p = kept.people[Math.min(kept.lockWho, kept.people.length - 1)], ex = !named(p), use = ex ? I.EXAMPLE : p, ph = phoneOf();
        const text = I.qrText(use, day, { address: false });
        if (!ex && kept.lockQr) { await makeCodes([text], () => alive && my === buildSeq); if (!alive || my !== buildSeq) return; }
        const c = !kept.lockQr ? undefined : ex ? I.SAMPLE : codes.get(text); // the example: where its code goes (none is made of made-up details)
        const b = I.lockPage(use, c && !(c instanceof Error) ? c : null, { w: ph.w, h: ph.h, today: day });
        if (c instanceof Error) b.notes.push(`No QR code: ${c.message}. Shorter notes make it fit.`);
        built = { ...b, example: ex, size: { w: ph.w, h: ph.h } };
      } else {
        const who = kept.people.filter((p) => named(p) && !kept.off.has(p)), ex = !who.length, list = ex ? [I.EXAMPLE] : who;
        const qrOn = kept.make === 'card' ? kept.qr : kept.stQr, address = kept.make === 'card';
        let map = codes;
        if (ex) map = new Map([[I.qrText(I.EXAMPLE, day, { address, name: kept.make === 'card' || kept.stName }), I.SAMPLE]]); // the example: where its code goes (none is made of made-up details)
        else if (qrOn) {
          await makeCodes(list.map((p) => I.qrText(p, day, { address, name: kept.make === 'card' || kept.stName })), () => alive && my === buildSeq);
          if (!alive || my !== buildSeq) return;
        }
        const b = kept.make === 'card'
          ? I.walletPages(list, map, { paper: kept.paper, copies: ex ? 1 : kept.copies, qr: qrOn, today: day })
          : I.stickerPages(list, map, { sheet: L.sheetById(kept.sheetId)!, copies: ex ? 1 : kept.stickers, start: ex ? 0 : kept.start, name: kept.stName, qr: qrOn, outline: kept.outline, today: day });
        built = { ...b, example: ex };
      }
      err = '';
    } catch (e) { if (!alive || my !== buildSeq) return; built = null; err = errMsg(e); }
    const b = built;
    const someone = kept.people.some(named);
    said.replaceChildren(...(err ? [note(err, 'warn')] : b?.example
      ? [note(someone && kept.make !== 'lock' ? 'Everyone is left out (“For”, above): pick someone to make their card.' : 'An example. Type a name and the details: the card is made of yours.', 'info')]
      : (b?.notes || []).filter((n) => !/^Type a name/.test(n)).map((n) => note(n, 'info'))));
    [...pdfSaves, ...picSaves].forEach((x) => { (x as HTMLButtonElement).disabled = !b?.pages.length || !!b.example; });
    info.textContent = !b?.pages.length || b.example ? '' : kept.make === 'lock' ? `${b.size!.w} × ${b.size!.h} px · ${phoneOf().name.replace(/, \d.*$/, '')}`
      : `${plural(b.count, kept.make === 'card' ? 'card' : 'sticker')} on ${plural(b.pages.length, 'page')} · ${kept.make === 'card' ? L.PAGES[kept.paper].name : L.mainCode(L.sheetById(kept.sheetId)!)}`;
    root.dataset.pages = String(b?.pages.length || 0); root.dataset.count = String(b?.example ? 0 : b?.count || 0);
    bump(root, 'built');
    draw();
  };

  // ---------------------------------------------------------------- details file
  const saveDetails = () => {
    if (kept.people.every(blank)) { toast('Type someone’s details first.', 'err'); return; }
    downloadBlob(new Blob([I.detailsFile(kept.people)], { type: 'application/json' }), 'emergency-card-details.json');
    toast('Details saved as a file on this device', 'ok');
  };
  const loadDetails = async () => {
    const [f] = await pickFiles('application/json,.json');
    if (!f || !alive) return;
    try {
      if (f.size > 2_000_000) throw new Error('This file is too large to be a details file.');
      const r = I.readDetails(await f.text());
      kept.people = r.people; kept.sel = 0; kept.removed = null; kept.off = new WeakSet(); kept.lockWho = 0;
      renderChips(); renderForm(); renderMake(); update();
      loaded.replaceChildren(...r.notes.map((n) => note(n, 'warn')));
      toast(`Details loaded: ${plural(r.people.length, 'person', 'people')}`, 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  const loaded = h('div', { class: 'stack' });

  // ---------------------------------------------------------------- the tab
  const peopleCard = card('The family',
    h('div', { class: 'row ic-tools' },
      button('Load details', loadDetails, { icon: 'FolderOpen', small: true, variant: 'ghost', title: 'Open a details file you saved earlier' }),
      button('Save details', saveDetails, { icon: 'Save', small: true, variant: 'ghost', title: 'Keep these details in a file on your device (nothing is stored in the browser)' })),
    chips, removedBox, loaded, form,
    h('p', { class: 'muted small' }, 'Nothing you type leaves this device, and nothing is kept in the browser: Save details keeps a file of your own, to open here again when something changes.'));
  peopleCard.classList.add('ic-a-people');
  const makeCard = card('What to make', makeBox);
  makeCard.classList.add('ic-a-make');
  const right = h('div', { class: 'ic-right' },
    card('Preview', h('div', { class: 'ic-bar' }, prev, pageLine, next, exPill, zoomBox), scroller, edges, info, said, done, printNote, saveBar));
  root.append(h('div', { class: 'ic-layout' }, peopleCard, makeCard, right));
  renderChips(); renderForm(); renderMake(); showSaves();
  let seen = '';
  const resized = () => {
    const k = `${scroller.clientWidth}x${window.innerHeight}`;
    if (k === seen) return;
    seen = k; if (built) draw();
  };
  const ro = new ResizeObserver(resized);
  ro.observe(scroller);
  window.addEventListener('resize', resized);
  update();
  onLeave('emergency', () => { alive = false; ro.disconnect(); window.removeEventListener('resize', resized); cancelAnimationFrame(raf); clearTimeout(typing); codes.clear(); });
};
// for the e2e suite: the page model of what is shown
export type { Page };
