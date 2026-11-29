// Magnifier (potentials #100; phones first, PCs too): the back camera — or a PC's webcam — as a magnifying glass for medicine
// labels, bills and small print. Zoom by the camera's own zoom where the browser offers it (sharper) and digitally beyond it;
// pinch, drag, the wheel, the slider or the keys; freeze the picture and move around it; looks for reading — high contrast, white
// on black, yellow on black, black on yellow — drawn live by the browser's own filters (CSS), and the same looks in imgproc.wasm
// (`p_look`) for a picture saved; the light (the torch) where the phone lets a page switch it on, else said; full screen; the
// screen kept on while it runs. Nothing at open: the camera with Start, imgproc with the first picture saved; leaving the tab
// closes the camera. Nothing is stored or sent.
import { h, button, note, slider, segmented, toast, reveal, downloadBlob, canShareFiles, type Mount } from '../ui';
import { cameraError } from '../lib/camera';
import { onLeave } from '../lifecycle';
import { screenOn } from '../lib/wakelock';
import { imgproc } from '../wasm/imgproc';
import './magnifier.css';

type Look = 'none' | 'grey' | 'invert' | 'yellow' | 'onyellow';
const LOOKS: Array<[Look, string]> = [['none', 'Normal'], ['grey', 'High contrast'], ['invert', 'White on black'], ['yellow', 'Yellow on black'], ['onyellow', 'Black on yellow']];
const LOOK_ID: Record<Look, 0 | 1 | 2 | 3 | 4> = { none: 0, grey: 1, invert: 2, yellow: 3, onyellow: 4 };
/** the most digital zoom on top of the camera's own */
const DIGITAL_MAX = 8;
/** the largest zoom offered in all */
const ZOOM_MAX = 40;
const SIZE = { width: { ideal: 3840 }, height: { ideal: 2160 } };

// kept while the page is open (another tab and back): the look and its contrast
let keptLook: Look = 'none', keptContrast = 2;

export const mount: Mount = (root, ctx) => {
  const phone = ctx.isMobile;
  let stream: MediaStream | null = null, track: MediaStreamTrack | null = null, req = 0, gone = false;
  let hwMin = 1, hwMax = 1, hwStep = 0.1, hasHw = false, hasTorch = false, torch = false;
  let zoom = 1, hw = 1, cx = 0.5, cy = 0.5, frozen = false, frozenHw = 1;
  let look: Look = keptLook, contrast = keptContrast;
  let cams: string[] = [], cam = -1;
  let applying = false, wantHw = 1;
  const awake = screenOn();

  // ---------------------------------------------------------------- the view
  const video = h('video', { class: 'mg-media', autoplay: true, muted: true, playsInline: true, 'aria-hidden': 'true' } as any) as HTMLVideoElement;
  const still = h('canvas', { class: 'mg-media', hidden: true, 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const stage = h('div', { class: 'mg-stage' }, video, still);
  const tint = h('div', { class: 'mg-tint', hidden: true });
  const badge = h('div', { class: 'mg-badge', 'aria-hidden': 'true' }, '1×');
  const frozenBadge = h('div', { class: 'mg-frozen', hidden: true, 'aria-hidden': 'true' }, 'Frozen');
  const said = h('div', { class: 'sr-only', 'aria-live': 'polite' });
  const view = h('div', {
    class: 'mg-view', tabindex: '0', role: 'img',
    'aria-label': 'The magnified picture. Plus and minus zoom; the arrow keys move around; F freezes it.',
  }, stage, tint, badge, frozenBadge);
  const status = h('div', { class: 'field-hint', 'aria-live': 'polite' });

  const digital = () => zoom / (frozen ? frozenHw : hw);
  /** where the picture is: the stage scaled by the digital zoom, moved so that (cx, cy) of the frame is in the middle */
  const place = () => {
    const d = digital(), half = 0.5 / d;
    cx = Math.min(1 - half, Math.max(half, cx)); cy = Math.min(1 - half, Math.max(half, cy));
    stage.style.transform = `scale(${d}) translate(${((0.5 - cx) * 100).toFixed(3)}%, ${((0.5 - cy) * 100).toFixed(3)}%)`;
    const z = zoom >= 10 ? Math.round(zoom) : Math.round(zoom * 10) / 10;
    badge.textContent = `${z}×`;
    zoomCtl.value = Math.log(zoom);
  };
  /** the view takes the frame's shape exactly (a phone turned gives the other shape), so the stage is the frame */
  const fit = () => {
    const w = frozen ? still.width : video.videoWidth, hh = frozen ? still.height : video.videoHeight;
    if (!w || !hh) return;
    view.style.setProperty('--ar', `${w} / ${hh}`); view.style.setProperty('--arn', String(w / hh));
  };
  const showLook = () => {
    stage.className = `mg-stage mg-look-${look}`;
    stage.style.setProperty('--k', String(contrast));
    tint.hidden = look !== 'yellow' && look !== 'onyellow';
    contrastCtl.hidden = look === 'none';
  };

  // ---------------------------------------------------------------- zoom: the camera's own first, then digital
  const minZoom = () => (frozen ? frozenHw : hasHw ? hwMin : 1);
  const maxZoom = () => Math.min(ZOOM_MAX, (frozen ? frozenHw : hasHw ? hwMax : 1) * DIGITAL_MAX);
  const applyHw = async () => {
    if (!track || !hasHw || applying) return;
    applying = true;
    try {
      while (track && Math.abs(wantHw - hw) > 1e-6) {
        const z = wantHw;
        try { await track.applyConstraints({ advanced: [{ zoom: z } as any] }); hw = z; } catch { hasHw = false; hw = 1; break; }
        place();
      }
    } finally { applying = false; }
  };
  const setZoom = (z: number, quiet = false) => {
    zoom = Math.min(maxZoom(), Math.max(minZoom(), z));
    if (!frozen && hasHw) {
      const s = Math.round(Math.min(hwMax, Math.max(hwMin, zoom)) / hwStep) * hwStep;
      wantHw = Math.min(hwMax, Math.max(hwMin, s));
      void applyHw();
    }
    place();
    if (!quiet) said.textContent = `${badge.textContent} zoom`;
  };
  const zoomCtl = slider({ label: 'Zoom', min: 0, max: Math.log(ZOOM_MAX), step: 0.01, value: 0, fmt: (v) => `${(Math.exp(v) >= 10 ? Math.round(Math.exp(v)) : Math.round(Math.exp(v) * 10) / 10)}×`, onInput: (v) => setZoom(Math.exp(v), true) });
  const zoomIn = button('', () => setZoom(zoom * 1.25), { icon: 'ZoomIn', title: 'Zoom in (+)' });
  const zoomOut = button('', () => setZoom(zoom / 1.25), { icon: 'ZoomOut', title: 'Zoom out (−)' });
  zoomIn.setAttribute('aria-label', 'Zoom in'); zoomOut.setAttribute('aria-label', 'Zoom out');

  // ---------------------------------------------------------------- moving around: drag, pinch, the wheel, the keys
  const pts = new Map<number, { x: number; y: number }>();
  let pinch0 = 0, zoom0 = 1;
  view.addEventListener('pointerdown', (e) => {
    if (!stream) return;
    view.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoom; }
  });
  view.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const r = view.getBoundingClientRect(), d = digital();
    if (pts.size === 1) {
      cx -= (e.clientX - p.x) / r.width / d; cy -= (e.clientY - p.y) / r.height / d;
      place();
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch0 > 0) { const [a, b] = [...pts.values()]; setZoom(zoom0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch0, true); }
  });
  const up = (e: PointerEvent) => { const pinched = pts.size === 2; pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; if (pinched) said.textContent = `${badge.textContent} zoom`; };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('wheel', (e) => {
    if (!stream || !(e.ctrlKey || wrap.classList.contains('mg-full'))) return; // the page scrolls; Ctrl + the wheel (or full screen) zooms
    e.preventDefault();
    setZoom(zoom * Math.exp(-e.deltaY / 400));
  }, { passive: false });
  view.addEventListener('keydown', (e) => {
    if (!stream) return;
    const step = 0.1 / digital();
    const k = e.key;
    if (k === '+' || k === '=') setZoom(zoom * 1.25);
    else if (k === '-' || k === '_') setZoom(zoom / 1.25);
    else if (k === 'ArrowLeft') { cx -= step; place(); }
    else if (k === 'ArrowRight') { cx += step; place(); }
    else if (k === 'ArrowUp') { cy -= step; place(); }
    else if (k === 'ArrowDown') { cy += step; place(); }
    else if (k === 'f' || k === 'F') void toggleFreeze();
    else if ((k === 'l' || k === 'L') && hasTorch) void setTorch(!torch);
    else if (k === '0') { setZoom(minZoom()); cx = cy = 0.5; place(); }
    else return;
    e.preventDefault();
  });

  // ---------------------------------------------------------------- freeze, the light, full screen, save
  const freezeBtn = button('Freeze', () => void toggleFreeze(), { variant: 'primary', icon: 'Pause' });
  const liveBtn = button('Live', () => void toggleFreeze(), { variant: 'primary', icon: 'Play' });
  liveBtn.hidden = true;
  const toggleFreeze = async () => {
    if (!stream) return;
    if (!frozen) {
      if (!video.videoWidth) return;
      still.width = video.videoWidth; still.height = video.videoHeight;
      still.getContext('2d')!.drawImage(video, 0, 0);
      frozen = true; frozenHw = hw;
      video.hidden = true; still.hidden = false; frozenBadge.hidden = false;
      freezeBtn.hidden = true; liveBtn.hidden = false; fsFreeze.setLabel('Live');
      status.textContent = 'Frozen: zoom and move around the picture. “Live” goes back to the camera.';
    } else {
      frozen = false;
      video.hidden = false; still.hidden = true; frozenBadge.hidden = true;
      freezeBtn.hidden = false; liveBtn.hidden = true; fsFreeze.setLabel('Freeze');
      status.textContent = '';
      setZoom(zoom, true);
    }
    fit(); place();
    said.textContent = frozen ? 'Frozen' : 'Live';
  };
  const lightBtn = button('Light', () => void setTorch(!torch), { icon: 'Flashlight' });
  lightBtn.hidden = true;
  const setTorch = async (on: boolean) => {
    if (!track || !hasTorch) return;
    try { await track.applyConstraints({ advanced: [{ torch: on } as any] }); torch = on; }
    catch { torch = false; hasTorch = false; lightBtn.hidden = true; lightNote.hidden = false; }
    lightBtn.setAttribute('aria-pressed', String(torch));
    lightBtn.setLabel(torch ? 'Light off' : 'Light');
  };
  const lightNote = h('p', { class: 'small muted', hidden: true },
    'The light: this browser does not let a page switch on the phone’s light (Chrome on Android does on most phones). Use a lamp, or the torch from the phone’s quick settings.');

  const wrap = h('div', { class: 'mg-wrap' });
  const fsFreeze = button('Freeze', () => void toggleFreeze());
  const fsLeave = button('Leave full screen', () => void setFull(false), { icon: 'Minimize' });
  const fullBar = h('div', { class: 'mg-fullbar' }, fsFreeze, fsLeave);
  const fullBtn = button('Full screen', () => void setFull(!wrap.classList.contains('mg-full')), { icon: 'Maximize' });
  const setFull = async (on: boolean) => {
    wrap.classList.toggle('mg-full', on);
    document.documentElement.classList.toggle('mg-full-open', on);
    fullBtn.setLabel(on ? 'Leave full screen' : 'Full screen');
    try {
      if (on && !document.fullscreenElement && wrap.requestFullscreen) await wrap.requestFullscreen({ navigationUI: 'hide' } as any);
      if (!on && document.fullscreenElement) await document.exitFullscreen();
    } catch { /* the overlay alone (iPhones) */ }
    view.focus();
  };
  const fsChange = () => { if (!document.fullscreenElement && wrap.classList.contains('mg-full')) void setFull(false); };
  document.addEventListener('fullscreenchange', fsChange);

  /** what is in view, at the camera's own pixels, in the look shown */
  const saveBtn = button('Save picture', async () => {
    if (!stream) return;
    const src: CanvasImageSource = frozen ? still : video;
    const W = frozen ? still.width : video.videoWidth, H = frozen ? still.height : video.videoHeight;
    if (!W || !H) return;
    const d = digital(), w = Math.max(1, Math.round(W / d)), hh = Math.max(1, Math.round(H / d));
    const x = Math.min(W - w, Math.max(0, Math.round(cx * W - w / 2))), y = Math.min(H - hh, Math.max(0, Math.round(cy * H - hh / 2)));
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(src, x, y, w, hh, 0, 0, w, hh);
    if (look !== 'none') {
      const id = g.getImageData(0, 0, w, hh);
      const out = await imgproc('look', { data: id.data, width: w, height: hh }, LOOK_ID[look], contrast);
      g.putImageData(new ImageData(out.data as Uint8ClampedArray<ArrayBuffer>, w, hh), 0, 0);
    }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) { toast('The picture could not be kept — the device is short of memory.', 'err'); return; }
    const t = new Date(), p = (n: number) => String(n).padStart(2, '0');
    const name = `magnifier-${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}${p(t.getSeconds())}.jpg`;
    const what = `${w} × ${hh}${look === 'none' ? '' : `, ${LOOKS.find(([k]) => k === look)![1].toLowerCase()}`}`;
    const file = new File([blob], name, { type: 'image/jpeg' });
    shot = null; shareBtn.hidden = true;
    if (phone && canShareFiles([file])) {
      try { await navigator.share({ files: [file] }); status.textContent = `Shared ${name} (${what}).`; return; }
      catch (e: any) {
        if (e?.name === 'AbortError') { status.textContent = 'Not shared.'; return; }
        // the tap was used up while the picture was made (Safari): Share is a tap of its own
        shot = file; shareBtn.hidden = false;
        status.textContent = `${name} is ready (${what}) — tap “Share the picture” to save it to Photos or send it.`;
        return;
      }
    }
    downloadBlob(blob, name);
    status.textContent = `Saved ${name} (${what}).`;
  }, { icon: 'Download' });
  let shot: File | null = null;
  const shareBtn = button('Share the picture', async () => {
    const f = shot;
    if (!f) return;
    try { await navigator.share({ files: [f] }); status.textContent = `Shared ${f.name}.`; shot = null; shareBtn.hidden = true; }
    catch (e: any) { if (e?.name !== 'AbortError') { downloadBlob(f, f.name); status.textContent = `Saved ${f.name}.`; } }
  }, { icon: 'Share2', variant: 'primary' });
  shareBtn.hidden = true;
  const switchBtn = button('Switch camera', () => { cam = (cam + 1) % Math.max(1, cams.length); void start(); }, { icon: 'SwitchCamera', variant: 'ghost' });
  switchBtn.hidden = true;
  const stopBtn = button('Stop', () => stop(), { icon: 'X', variant: 'ghost' });

  // ---------------------------------------------------------------- the camera
  const release = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; track = null; video.srcObject = null; };
  const stop = (why = '') => {
    req++;
    if (wrap.classList.contains('mg-full')) void setFull(false);
    release(); awake.off();
    frozen = false; torch = false; hasTorch = false; hasHw = false; hw = 1; zoom = 1; cx = cy = 0.5;
    video.hidden = false; still.hidden = true; frozenBadge.hidden = true;
    freezeBtn.hidden = false; liveBtn.hidden = true;
    live.hidden = true; viewCard.hidden = true; startCard.hidden = false; startBar.hidden = false; lightBtn.hidden = true; lightNote.hidden = true; shot = null; shareBtn.hidden = true; fsFreeze.setLabel('Freeze');
    status.textContent = ''; startStatus.textContent = why;
  };
  const start = async () => {
    const my = ++req;
    release();
    startStatus.textContent = 'Asking for the camera…';
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: false, video: phone ? { facingMode: { ideal: 'environment' }, ...SIZE } : { ...(cams[cam] ? { deviceId: { exact: cams[cam] } } : {}), ...SIZE } });
    } catch (e) {
      if (my === req && !gone) { stop(); toast(cameraError(e, 'camera', 'try again').message, 'err'); }
      return;
    }
    if (my !== req || gone) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s; track = s.getVideoTracks()[0] ?? null;
    video.srcObject = s; video.play().catch(() => {});
    live.hidden = false; viewCard.hidden = false; startCard.hidden = true; startBar.hidden = true; status.textContent = ''; startStatus.textContent = '';
    track?.addEventListener('ended', () => { if (stream === s) { stop(); toast('The camera stopped — it was unplugged, or another app took it.', 'err'); } });
    const caps: any = track?.getCapabilities?.() ?? {};
    hasHw = !!(caps.zoom && caps.zoom.max > Math.max(1, caps.zoom.min ?? 1));
    // below 1× (an ultra-wide lens) is no magnifier's: the camera's own zoom from 1× up
    if (hasHw) { hwMin = Math.max(1, caps.zoom.min ?? 1); hwMax = caps.zoom.max; hwStep = caps.zoom.step || 0.1; hw = Math.max(hwMin, track?.getSettings?.().zoom ?? hwMin); wantHw = hw; }
    hasTorch = caps.torch === true;
    lightBtn.hidden = !hasTorch; lightNote.hidden = hasTorch || !phone;
    torch = false; lightBtn.setAttribute('aria-pressed', 'false'); lightBtn.setLabel('Light');
    try { if ((caps.focusMode as string[] | undefined)?.includes('continuous')) await track!.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] }); } catch { /* the camera's own focus */ }
    zoom = Math.max(minZoom(), Math.min(maxZoom(), zoom)); setZoom(zoom, true);
    video.addEventListener('loadedmetadata', () => { if (stream === s) { fit(); place(); reveal(wrap); } }, { once: true });
    fit(); place(); reveal(wrap);
    awake.on();
    try {
      cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.deviceId);
      const id = track?.getSettings?.().deviceId; cam = id ? cams.indexOf(id) : -1;
    } catch { cams = []; }
    if (my === req) switchBtn.hidden = phone || cams.length < 2;
    view.focus();
  };
  const startBtn = button('Start the magnifier', () => void start(), { variant: 'primary', icon: 'ZoomIn' });
  // on phones `.actions` is the fixed bar at the foot: Start's while the camera is off, Freeze's while it runs
  const startBar = h('div', { class: 'actions' }, startBtn);
  const startStatus = h('div', { class: 'field-hint', 'aria-live': 'polite' });
  // a phone turned: the camera's picture takes the other shape
  video.addEventListener('resize', () => { if (stream && !frozen) { fit(); place(); } });

  // ---------------------------------------------------------------- looks
  const lookCtl = segmented(LOOKS, look, (v) => { look = keptLook = v; showLook(); said.textContent = LOOKS.find(([k]) => k === v)![1]; });
  lookCtl.setAttribute('aria-label', 'Look');
  const contrastCtl = slider({ label: 'Contrast', min: 1, max: 4, step: 0.1, value: contrast, fmt: (v) => `${v.toFixed(1)}×`, onInput: (v) => { contrast = keptContrast = v; showLook(); } });

  const live = h('div', { class: 'stack', hidden: true },
    h('div', { class: 'mg-zoom row' }, zoomOut, zoomCtl, zoomIn),
    h('div', { class: 'actions mg-actions' }, freezeBtn, liveBtn, lightBtn, fullBtn),
    h('div', { class: 'row mg-more' }, saveBtn, shareBtn, switchBtn, stopBtn),
    lightNote,
    h('div', { class: 'stack' }, h('div', { class: 'field-label' }, 'Look'), lookCtl, contrastCtl));
  wrap.append(view, fullBar, said);
  // the picture and its controls are part of the page only while the camera runs
  // on a wide screen the controls stand beside the picture (all of them in sight), on a phone under it
  const viewCard = h('div', { class: 'card stack mg-card', hidden: true }, wrap, h('div', { class: 'stack mg-side' }, live, status));
  showLook(); place();

  // the words on how to use it, and Start: shown while the camera is off (the picture takes their place)
  const startCard = h('div', { class: 'card stack' },
      h('p', { class: 'muted' }, phone
        ? 'Your phone’s back camera as a magnifying glass — medicine labels, bills, small print. Zoom with two fingers or the slider, freeze the picture to read it in comfort, and choose a look that is easier on the eyes.'
        : 'Your webcam as a magnifying glass — hold small print up to it. Zoom with the slider, + and −, or Ctrl and the wheel; freeze the picture and move around it with the mouse or the arrow keys.'),
      startBar, startStatus);
  root.append(
    startCard,
    viewCard,
    note(phone
      ? 'Everything stays on this phone: the camera’s picture is not recorded or sent. Hold the phone steady a hand’s width above the print; for very small print, zoom in, then Freeze and move around the picture.'
      : 'Everything stays on this computer: the webcam’s picture is not recorded or sent. Hold the print a hand’s width from the webcam, in good light; zoom in, then Freeze and move around the picture.', 'info'));

  onLeave('magnifier', () => { gone = true; stop(); awake.dispose(); document.removeEventListener('fullscreenchange', fsChange); document.documentElement.classList.remove('mg-full-open'); });
  return () => { gone = true; stop(); awake.dispose(); document.removeEventListener('fullscreenchange', fsChange); document.documentElement.classList.remove('mg-full-open'); };
};
