// Magnifier (#/magnifier, PC + phones; potentials #100) end to end, on a stand-in camera that shows a known picture (a grey block, a
// red block, a black square in the middle, white paper): nothing fetched or asked for as the tab opens; Start opens the webcam (a
// PC) or the back camera (a phone) and keeps the screen on; zoom by the keys, the slider, Ctrl + the wheel and a pinch — on a
// phone whose camera zooms, the camera's own zoom first and digital zoom beyond it; moving round by the keys and a drag; the
// picture saved is what is in view at the camera's own pixels (its size, and the blocks where the view shows them); the four looks
// on the saved pixels (imgproc's p_look, fetched with the first) and on the screen (the browser's filters) alike; Freeze keeps the
// frame while the camera's picture changes, Live goes back; the light (the torch) where the camera has one, else said on phones;
// full screen and its way out; Stop and leaving the tab close the camera, also one that answers late; a refusal said; a second
// webcam; the look kept while the page is open; a phone shares the picture (or offers Share as a tap of its own); WCAG 2.2 A / AA in
// both themes; the phone's layout.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageInfo, decodeInPage, regionMeans } from '../lib/imgcheck.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

// the stand-in camera: 1280 × 720; scene A = white paper, a grey block (#a0a0a0) at 360 – 560 × 200 – 400, a red one (#c04020)
// at 720 – 920 × 200 – 400, a black square at 620 – 660 × 340 – 380 (the middle), a line of text; scene B = all blue.
// o.caps: the camera zooms 1 – 5× by itself and has a light; o.two: two webcams. Every getUserMedia call (__gum), track (__tracks),
// applyConstraints (__applied), wake lock (__wl) and share (__shared) is kept.
const fakeCam = (o) => {
  Object.assign(window, { __tracks: [], __gum: [], __applied: [], __wl: [], __shared: [] });
  navigator.mediaDevices.getUserMedia = async (c) => {
    window.__gum.push(JSON.parse(JSON.stringify(c)));
    if (window.__gumDelay) await new Promise((r) => setTimeout(r, window.__gumDelay));
    if (window.__gumError) throw new DOMException('blocked by the test', window.__gumError);
    const id = c.video?.deviceId?.exact || 'cam-a', W = 1280, H = 720;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const paint = () => {
      if ((window.__scene || 'A') === 'B') { g.fillStyle = '#2050c0'; g.fillRect(0, 0, W, H); return; }
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#a0a0a0'; g.fillRect(360, 200, 200, 200);
      g.fillStyle = '#c04020'; g.fillRect(720, 200, 200, 200);
      g.fillStyle = '#000000'; g.fillRect(620, 340, 40, 40);
      g.fillStyle = '#111111'; g.font = '28px serif'; g.fillText(`Paracetamol 500 mg · Exp. 03/2028 · ${id}`, 60, 640);
    };
    paint(); setInterval(paint, 60);
    const s = cv.captureStream(20), t = s.getVideoTracks()[0], settings = t.getSettings.bind(t);
    let zoom = 1, torch = false;
    if (o.caps) {
      t.getCapabilities = () => ({ zoom: { min: 1, max: 5, step: 0.1 }, torch: true, focusMode: ['continuous', 'manual'] });
      t.getSettings = () => ({ ...settings(), deviceId: id, zoom, torch });
      t.applyConstraints = async (k) => { window.__applied.push(JSON.parse(JSON.stringify(k))); const a = k.advanced?.[0] || {}; if ('zoom' in a) zoom = a.zoom; if ('torch' in a) torch = a.torch; };
    } else {
      t.getCapabilities = () => ({});
      t.getSettings = () => ({ ...settings(), deviceId: id });
    }
    window.__tracks.push(t);
    return s;
  };
  navigator.mediaDevices.enumerateDevices = async () => (o.two ? ['cam-a', 'cam-b'] : ['cam-a']).map((deviceId) => ({ deviceId, kind: 'videoinput', label: deviceId, groupId: deviceId }));
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
    window.__wl.push('on');
    const l = { released: false, async release() { if (!l.released) { l.released = true; window.__wl.push('off'); } }, addEventListener() {} };
    return l;
  } } });
  if (o.share) {
    navigator.canShare = () => true;
    navigator.share = async (d) => {
      if (window.__shareRefuse) throw new DOMException('the tap was used up', 'NotAllowedError');
      window.__sharedFile = d.files[0]; window.__shared.push(`${d.files[0].name}:${d.files[0].type}`);
    };
  }
};

export default async ({ base, page: newPage, ok, download, devices, tmp, info }) => {
  const pc = await newPage({ viewport: { width: 1280, height: 900 } });
  const asked = [];
  pc.on('request', (r) => asked.push(r.url()));
  await pc.addInitScript(fakeCam, { caps: false });
  await pc.goto(base + '#/magnifier');
  const start = pc.getByRole('button', { name: 'Start the magnifier' });
  await start.waitFor();
  await pc.waitForTimeout(400);
  ok(!asked.some((u) => /\.wasm|vendor\/|models\//.test(u)) && (await pc.evaluate(() => window.__gum.length)) === 0, 'nothing fetched and no camera asked for as the tab opens');
  ok(await pc.locator('.mg-card').isHidden(), 'the picture’s card is not shown before Start');

  const view = pc.locator('.mg-view'), badge = pc.locator('.mg-badge');
  const running = (p = pc) => p.waitForFunction(() => document.querySelector('.mg-view video')?.videoWidth > 0, null, { timeout: 15000 });
  const tf = (p = pc) => p.locator('.mg-stage').evaluate((e) => e.style.transform);
  const scaleOf = async (p = pc) => +(await tf(p)).match(/scale\(([\d.e+-]+)\)/)[1];
  const shiftOf = async (p = pc) => (await tf(p)).match(/translate\(([-\d.]+)%, ([-\d.]+)%\)/).slice(1).map(Number);
  const wheel = (p, dy, ctrl = true) => p.locator('.mg-view').evaluate((v, [dy, ctrl]) => v.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: ctrl, bubbles: true, cancelable: true })), [dy, ctrl]);
  const zoomTo2 = async (p = pc) => { await p.locator('.mg-view').focus(); await p.keyboard.press('0'); await wheel(p, -400 * Math.log(2)); };

  // ---- Start: the webcam, its picture, the view in the picture's own shape, the screen kept on
  await start.click();
  await running();
  const gum = (await pc.evaluate(() => window.__gum))[0];
  ok(gum && gum.video && !gum.video.facingMode && gum.video.width?.ideal === 3840 && gum.audio === false, `a PC asks for its webcam at up to 4K, no sound (${JSON.stringify(gum)})`);
  const box = await view.boundingBox();
  ok(Math.abs(box.width / box.height - 1280 / 720) < 0.01 && box.width > 600, `the view takes the camera’s shape (${Math.round(box.width)} × ${Math.round(box.height)})`);
  ok(await badge.innerText() === '1×' && (await pc.evaluate(() => window.__wl)).includes('on'), 'it starts at 1× and keeps the screen on');
  ok(await pc.getByRole('button', { name: 'Light', exact: true }).isHidden() && await pc.locator('.mg-card p.small').isHidden(), 'a webcam without a light: no Light button and no note on a PC');
  ok(await pc.getByRole('button', { name: 'Switch camera' }).isHidden(), 'one webcam: no Switch camera');

  // ---- zoom: the keys, the slider, Ctrl + the wheel; its limits
  await view.focus();
  for (let i = 0; i < 3; i++) await pc.keyboard.press('+');
  ok(Math.abs(await scaleOf() - 1.953125) < 1e-4 && await badge.innerText() === '2×', `+ three times: 1.25³ = 1.95× (${await tf()})`);
  await pc.keyboard.press('-');
  ok(Math.abs(await scaleOf() - 1.5625) < 1e-4 && await badge.innerText() === '1.6×', '− once: 1.56×, shown as 1.6×');
  for (let i = 0; i < 20; i++) await pc.keyboard.press('+');
  ok(await scaleOf() === 8 && await badge.innerText() === '8×', 'a webcam without its own zoom: at most 8× (digital)');
  await pc.keyboard.press('0');
  ok(await scaleOf() === 1 && await badge.innerText() === '1×', '0: back to 1×');
  await pc.locator('.mg-zoom input[type=range]').evaluate((r) => { r.value = String(Math.log(4)); r.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(Math.abs(await scaleOf() - 4) < 0.05 && await badge.innerText() === '4×', `the slider: 4× (${await scaleOf()})`);
  await wheel(pc, 400, false);
  ok(Math.abs(await scaleOf() - 4) < 0.05, 'the wheel alone scrolls the page — it does not zoom');
  await zoomTo2();
  ok(Math.abs(await scaleOf() - 2) < 1e-4 && await badge.innerText() === '2×', 'Ctrl + the wheel zooms (to exactly 2× here)');

  // ---- moving round: the arrow keys, held at the picture's edges; a drag
  await pc.keyboard.press('ArrowRight');
  let [sx, sy] = await shiftOf();
  ok(Math.abs(sx + 5) < 1e-3 && Math.abs(sy) < 1e-3, `→ at 2×: a twentieth of the picture to the right (${await tf()})`);
  for (let i = 0; i < 12; i++) await pc.keyboard.press('ArrowLeft');
  [sx] = await shiftOf();
  ok(Math.abs(sx - 25) < 1e-3, 'held at the picture’s left edge (no black beside it)');
  await zoomTo2();
  { const b = await view.boundingBox(); await pc.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await pc.mouse.down(); await pc.mouse.move(b.x + b.width / 2 + 128, b.y + b.height / 2, { steps: 4 }); await pc.mouse.up();
    [sx] = await shiftOf();
    ok(Math.abs(sx - 128 / b.width / 2 * 100) < 0.05, `a drag moves the picture with the pointer (${sx.toFixed(3)} %)`); }

  // ---- saving: what is in view, at the camera's own pixels
  const save = () => download(pc, () => pc.getByRole('button', { name: 'Save picture' }).click());
  const at = (x, y, w = 640, h = 360) => [x / (w - 1), y / (h - 1)];
  await zoomTo2();
  let file = await save(), inf = imageInfo(file);
  let d = await decodeInPage(pc, file, [at(140, 120), at(500, 120), at(320, 180), at(320, 320)]);
  const near = (p, want, tol) => p.slice(0, 3).every((v, i) => Math.abs(v - want[i]) <= tol);
  ok(/magnifier-\d{8}-\d{6}\.jpg$/.test(file) && inf.type === 'jpeg' && inf.width === 640 && inf.height === 360, `at 2× the middle of the 1280 × 720 picture is saved: ${inf.width} × ${inf.height} (${file.split('-').slice(-2).join('-')})`);
  ok(near(d.px[0], [160, 160, 160], 10) && near(d.px[1], [192, 64, 32], 16) && near(d.px[2], [0, 0, 0], 40) && near(d.px[3], [255, 255, 255], 18),
    `…the grey block, the red block, the black square and the paper where the view shows them (${JSON.stringify(d.px.map((p) => p.slice(0, 3)))})`);
  ok(!asked.some((u) => /imgproc[^/]*\.wasm/.test(u)), 'a picture saved as it is needs no engine');
  await view.focus(); await pc.keyboard.press('ArrowRight');
  file = await save(); d = await decodeInPage(pc, file, [at(256, 180), at(320, 180)]);
  ok(near(d.px[0], [0, 0, 0], 40) && near(d.px[1], [255, 255, 255], 18), `moved right by a twentieth, the square is saved 64 px further left (${JSON.stringify(d.px.map((p) => p.slice(0, 3)))})`);

  // ---- the looks: on the saved pixels (imgproc's p_look) and on the screen (the browser's filters), alike
  const screenAt = async (fx, fy) => {
    await view.scrollIntoViewIfNeeded();
    const b = await view.boundingBox(), x = b.x + fx * b.width, y = b.y + fy * b.height;
    const p = join(tmp, `mg-screen-${Date.now()}.png`);
    writeFileSync(p, await pc.screenshot({ clip: { x: x - 4, y: y - 4, width: 9, height: 9 } }));
    return (await regionMeans(pc, p, [[0.2, 0.2, 0.8, 0.8]]))[0];
  };
  const lookBtn = (name) => pc.locator('.mg-card .seg').getByRole('radio', { name, exact: true });
  await zoomTo2();
  const pts = [at(140, 120), at(500, 120), at(320, 180), at(320, 320)];
  // the grey block 160 → contrast 2 round the middle → 192.5; the red block's grey (Rec. 709) 89 → 50.5
  const LOOK = {
    'High contrast': { cls: 'grey', tint: false, want: [[192, 192, 192], [51, 51, 51], [0, 0, 0], [255, 255, 255]] },
    'White on black': { cls: 'invert', tint: false, want: [[63, 63, 63], [205, 205, 205], [255, 255, 255], [0, 0, 0]] },
    'Yellow on black': { cls: 'yellow', tint: true, want: [[63, 63, 0], [205, 205, 0], [255, 255, 0], [0, 0, 0]] },
    'Black on yellow': { cls: 'onyellow', tint: true, want: [[192, 192, 0], [51, 51, 0], [0, 0, 0], [255, 255, 0]] },
  };
  let first = true;
  for (const [name, L] of Object.entries(LOOK)) {
    await lookBtn(name).click();
    ok(await pc.locator('.mg-stage').getAttribute('class') === `mg-stage mg-look-${L.cls}` && await pc.locator('.mg-tint').isHidden() === !L.tint && await pc.getByText('Contrast', { exact: true }).isVisible(),
      `“${name}”: the look on the screen, ${L.tint ? 'a yellow layer over it, ' : ''}the contrast offered`);
    file = await save(); d = await decodeInPage(pc, file, pts);
    ok(d.px.every((p, i) => near(p, L.want[i], 16)), `“${name}” saved: ${JSON.stringify(d.px.map((p) => p.slice(0, 3)))} (want ${JSON.stringify(L.want)})`);
    if (first) { ok(asked.filter((u) => /imgproc[^/]*\.wasm/.test(u)).length === 1, 'imgproc fetched with the first look saved'); first = false; }
    // the screen: the grey block's middle and the square's, drawn by the browser's filters, as the file has them
    const sGrey = await screenAt((460 - 320) / 640, (300 - 180) / 360), sSq = await screenAt(0.5, 0.5);
    ok(near(sGrey, L.want[0], 14) && near(sSq, L.want[2], 14), `“${name}” on the screen as in the file (grey block ${sGrey.slice(0, 3).map(Math.round)}, square ${sSq.slice(0, 3).map(Math.round)})`);
  }
  await lookBtn('High contrast').click();
  await pc.locator('.mg-card .slider', { hasText: 'Contrast' }).locator('input').evaluate((r) => { r.value = '1'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  file = await save(); d = await decodeInPage(pc, file, pts);
  ok(near(d.px[0], [160, 160, 160], 12) && near(d.px[1], [89, 89, 89], 12) && await pc.locator('.mg-stage').evaluate((e) => e.style.getPropertyValue('--k')) === '1',
    `contrast 1×: the grey of each colour, no more (${JSON.stringify(d.px.slice(0, 2).map((p) => p.slice(0, 3)))})`);

  // ---- Freeze: the frame kept while the camera's picture changes; Live goes back
  await lookBtn('Normal').click();
  await view.focus(); await pc.keyboard.press('f');
  ok(await pc.locator('.mg-view canvas').isVisible() && await pc.locator('.mg-view video').isHidden() && await pc.locator('.mg-frozen').isVisible() && await pc.getByRole('button', { name: 'Live', exact: true }).isVisible(),
    'F freezes the picture: the frozen frame, the “Frozen” mark, Live');
  await pc.evaluate(() => { window.__scene = 'B'; }); await pc.waitForTimeout(400);
  file = await save(); d = await decodeInPage(pc, file, pts);
  ok(near(d.px[0], [160, 160, 160], 10) && near(d.px[2], [0, 0, 0], 40), `frozen, the picture saved is the frame kept, not the camera’s new one (${JSON.stringify(d.px.slice(0, 3).map((p) => p.slice(0, 3)))})`);
  await pc.getByRole('button', { name: 'Live', exact: true }).click();
  await pc.waitForTimeout(400);
  file = await save(); d = await decodeInPage(pc, file, pts);
  ok(d.px.every((p) => near(p, [32, 80, 192], 20)) && await pc.locator('.mg-frozen').isHidden(), `Live: the camera’s picture again (${JSON.stringify(d.px[0].slice(0, 3))})`);
  await pc.evaluate(() => { window.__scene = 'A'; });

  // ---- full screen and its way out
  await pc.getByRole('button', { name: 'Full screen' }).click();
  ok(await pc.locator('.mg-wrap').evaluate((e) => e.classList.contains('mg-full')) && await pc.locator('.mg-fullbar').isVisible(), 'full screen: the picture fills the window, with Freeze and the way out over it');
  { const b = await view.boundingBox(), vp = pc.viewportSize();
    ok(b.width <= vp.width + 1 && b.height <= vp.height + 1 && (Math.abs(b.width - vp.width) < 2 || Math.abs(b.height - vp.height) < 2), `…as large as the window allows in the picture’s shape (${Math.round(b.width)} × ${Math.round(b.height)})`); }
  const z0 = await scaleOf(); await wheel(pc, -100, false);
  ok(await scaleOf() > z0, 'in full screen the wheel alone zooms');
  await pc.locator('.mg-fullbar').getByRole('button', { name: 'Leave full screen' }).click();
  ok(!(await pc.locator('.mg-wrap').evaluate((e) => e.classList.contains('mg-full'))) && !(await pc.evaluate(() => document.documentElement.classList.contains('mg-full-open'))), '“Leave full screen” brings the page back');

  // ---- the look kept while the page is open
  await lookBtn('Black on yellow').click();
  await pc.locator('.mg-card .slider', { hasText: 'Contrast' }).locator('input').evaluate((r) => { r.value = '3'; r.dispatchEvent(new Event('input', { bubbles: true })); });

  // ---- Stop, and leaving the tab, close the camera
  await pc.getByRole('button', { name: 'Stop', exact: true }).click();
  ok(await pc.evaluate(() => window.__tracks.every((t) => t.readyState === 'ended')) && await pc.locator('.mg-card').isHidden() && await start.isVisible() && (await pc.evaluate(() => window.__wl)).includes('off'),
    'Stop: the camera closed, the screen let go, Start again');
  await start.click(); await running();
  await pc.evaluate(() => { location.hash = '#/'; }); await pc.locator('.tile').first().waitFor(); await pc.waitForTimeout(300);
  ok(await pc.evaluate(() => window.__tracks.length === 2 && window.__tracks.every((t) => t.readyState === 'ended')) && (await pc.evaluate(() => window.__wl)).filter((x) => x === 'off').length >= 2, 'leaving the tab closes the camera and lets the screen go');
  await pc.evaluate(() => { location.hash = '#/magnifier'; }); await start.waitFor();
  await start.click(); await running();
  ok(await lookBtn('Black on yellow').getAttribute('aria-checked') === 'true' && await pc.locator('.mg-stage').getAttribute('class') === 'mg-stage mg-look-onyellow'
    && await pc.locator('.mg-card .slider', { hasText: 'Contrast' }).locator('input').inputValue() === '3', 'back in the tab: the look and its contrast as they were');
  await pc.getByRole('button', { name: 'Stop', exact: true }).click();
  // a camera that answers after the tab was left is closed at once
  await pc.evaluate(() => { window.__gumDelay = 1200; });
  await start.click();
  await pc.evaluate(() => { location.hash = '#/'; }); await pc.waitForTimeout(1800);
  ok(await pc.evaluate(() => window.__tracks.length === 4 && window.__tracks[3].readyState === 'ended'), 'a camera that answers after the tab was left is closed at once');
  ok(!pc.errors.length, `no page errors ${pc.errors.slice(0, 3).join(' | ')}`);

  // ---- a refusal said; a second webcam
  { const p = await newPage({ viewport: { width: 1280, height: 900 } });
    await p.addInitScript(fakeCam, { caps: false }); await p.addInitScript(() => { window.__gumError = 'NotAllowedError'; });
    await p.goto(base + '#/magnifier'); await p.getByRole('button', { name: 'Start the magnifier' }).click();
    await p.locator('.toast').first().waitFor({ timeout: 5000 });
    ok(/The camera was not allowed/.test(await p.locator('.toast').first().innerText()) && await p.getByRole('button', { name: 'Start the magnifier' }).isVisible(), 'a camera refused: said in words, Start again');
    ok(!p.errors.length, `refused: no page errors ${p.errors.join(' | ')}`); }
  { const p = await newPage({ viewport: { width: 1280, height: 900 } });
    await p.addInitScript(fakeCam, { caps: false, two: true }); await p.goto(base + '#/magnifier');
    await p.getByRole('button', { name: 'Start the magnifier' }).click(); await running(p);
    const sw = p.getByRole('button', { name: 'Switch camera' }); await sw.waitFor();
    await sw.click(); await running(p); await p.waitForTimeout(200);
    const calls = await p.evaluate(() => window.__gum);
    ok(calls.length === 2 && calls[1].video.deviceId?.exact === 'cam-b' && await p.evaluate(() => window.__tracks[0].readyState === 'ended'), `two webcams: Switch camera opens the other one, the first closed (${JSON.stringify(calls[1].video.deviceId)})`); }

  // ---- WCAG 2.2 A / AA with the camera running, light and dark
  const ax = await newPage({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  await ax.addInitScript(fakeCam, { caps: false });
  for (const scheme of ['light', 'dark']) {
    await ax.emulateMedia({ colorScheme: scheme });
    await ax.goto('about:blank'); await ax.goto(base + '#/magnifier');
    await ax.getByRole('button', { name: 'Start the magnifier' }).click(); await running(ax);
    await ax.locator('.mg-card .seg').getByRole('radio', { name: 'White on black' }).click();
    if (!(await ax.evaluate(() => !!window.axe))) await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `${scheme} theme, the camera running: no WCAG 2.2 A / AA violation ${v.join(' | ')}`);
  }

  // ---- a phone whose camera zooms and has a light
  const ph = await newPage(devices['iPhone 13']);
  await ph.addInitScript(fakeCam, { caps: true, share: true });
  await ph.goto(base + '#/magnifier');
  await ph.getByRole('button', { name: 'Start the magnifier' }).click(); await running(ph);
  const pg = (await ph.evaluate(() => window.__gum))[0];
  ok(pg.video.facingMode?.ideal === 'environment', `a phone asks for its back camera (${JSON.stringify(pg.video.facingMode)})`);
  ok(await ph.evaluate(() => window.__applied.some((a) => a.advanced?.[0]?.focusMode === 'continuous')), '…and for its continuous focus');
  const light = ph.getByRole('button', { name: 'Light', exact: true });
  ok(await light.isVisible() && await ph.locator('.mg-card p.small').isHidden(), 'a camera with a light: the Light button, no note');
  await light.click();
  ok(await ph.evaluate(() => window.__applied.some((a) => a.advanced?.[0]?.torch === true)) && await ph.getByRole('button', { name: 'Light off' }).getAttribute('aria-pressed') === 'true', 'Light switches the camera’s light on (“Light off”, pressed)');
  await ph.getByRole('button', { name: 'Light off' }).click();
  ok(await ph.evaluate(() => window.__applied.at(-1).advanced?.[0]?.torch === false), '…and off');
  const slide = (p, z) => p.locator('.mg-zoom input[type=range]').evaluate((r, v) => { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); }, Math.log(z));
  const hwZoom = (p) => p.evaluate(() => [...window.__applied].reverse().find((a) => 'zoom' in (a.advanced?.[0] || {}))?.advanced[0].zoom);
  await slide(ph, 3); await ph.waitForTimeout(200);
  ok(Math.abs(await hwZoom(ph) - 3) < 1e-9 && Math.abs(await scaleOf(ph) - 1) < 0.01 && await ph.locator('.mg-badge').innerText() === '3×', `3×: the camera’s own zoom (applied ${await hwZoom(ph)}), nothing digital (${(await scaleOf(ph)).toFixed(3)})`);
  await slide(ph, 10); await ph.waitForTimeout(200);
  ok(Math.abs(await hwZoom(ph) - 5) < 1e-9 && Math.abs(await scaleOf(ph) - 2) < 0.02 && await ph.locator('.mg-badge').innerText() === '10×', `10×: the camera’s 5×, then 2× digital (${(await scaleOf(ph)).toFixed(3)})`);
  await slide(ph, 1); await ph.waitForTimeout(200);
  { // a pinch: the fingers twice as far apart → twice the zoom
    const b = await ph.locator('.mg-view').boundingBox(), M = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const cdp = await ph.context().newCDPSession(ph), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, force: 0.5, radiusX: 5, radiusY: 5 })) });
    await touch('touchStart', [[M.x - 40, M.y, 1], [M.x + 40, M.y, 2]]);
    for (const dd of [50, 60, 70, 80]) await touch('touchMove', [[M.x - dd, M.y, 1], [M.x + dd, M.y, 2]]);
    await touch('touchEnd', []);
    await ph.waitForTimeout(250);
    ok(await ph.locator('.mg-badge').innerText() === '2×' && Math.abs(await hwZoom(ph) - 2) < 1e-9, `a pinch from 80 to 160 px apart: 2×, by the camera’s own zoom (${await ph.locator('.mg-badge').innerText()}, applied ${await hwZoom(ph)})`);
  }
  // one fixed bar at the foot: Freeze's while the camera runs (Start's is gone)
  ok(await ph.evaluate(() => [...document.querySelectorAll('.actions')].filter((a) => a.getClientRects().length && getComputedStyle(a).position === 'fixed').length) === 1, 'phone: one bar at the foot — Freeze, Light, Full screen');
  const small = await ph.locator('.mg-card .btn, .mg-card .seg-btn, .mg-card input[type=range]').evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).length);
  ok(!small, `phone: every button and slider at least 44 px tall (${small} smaller)`);
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll');
  // saving on a phone: shared within the tap; when the tap is used up, Share is a tap of its own
  await ph.getByRole('button', { name: 'Save picture' }).click();
  await ph.waitForFunction(() => window.__shared.length === 1, null, { timeout: 10000 });
  ok(/^magnifier-\d{8}-\d{6}\.jpg:image\/jpeg$/.test((await ph.evaluate(() => window.__shared))[0]), `the picture shared (${(await ph.evaluate(() => window.__shared))[0]})`);
  await ph.evaluate(() => { window.__shareRefuse = true; });
  await ph.getByRole('button', { name: 'Save picture' }).click();
  const again = ph.getByRole('button', { name: 'Share the picture' }); await again.waitFor({ timeout: 10000 });
  ok(/is ready .* tap “Share the picture”/.test(await ph.locator('.mg-card .field-hint').last().innerText()), 'the tap used up: the picture is kept and “Share the picture” offered');
  await ph.evaluate(() => { window.__shareRefuse = false; }); await again.click();
  await ph.waitForFunction(() => window.__shared.length === 2, null, { timeout: 5000 });
  ok(await again.isHidden(), '…a tap shares it');
  ok(!ph.errors.length, `phone: no page errors ${ph.errors.join(' | ')}`);
  // a phone whose browser cannot switch the light: said
  { const p = await newPage(devices['iPhone 13']); await p.addInitScript(fakeCam, { caps: false });
    await p.goto(base + '#/magnifier'); await p.getByRole('button', { name: 'Start the magnifier' }).click(); await running(p);
    ok(await p.getByRole('button', { name: 'Light', exact: true }).isHidden() && /does not let a page switch on the phone’s light/.test(await p.locator('.mg-card p.small').innerText()), 'a phone whose browser cannot switch the light: said, with what to do instead');
    ok(Math.abs(await scaleOf(p) - 1) < 1e-9 && await p.getByRole('button', { name: 'Full screen' }).isVisible(), 'its zoom is digital, up to 8×'); }
  info('the looks’ pixels are held to the CSS filters’ formulas in tests/unit/imgproc.test.mjs; here the saved file and the screen agree');
};
