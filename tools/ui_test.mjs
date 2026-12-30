// Checks PainMap 3D on desktop, tablet and phone screens, in the Edge browser already on this PC.
// Run after `python build.py --skip-data`:  node tools/ui_test.mjs [folder-for-pictures]
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appUrl = pathToFileURL(path.join(root, 'painmap-3d-offline.html')).href;
const pictures = process.argv[2] || path.join(os.tmpdir(), 'painmap-ui');
const axeSource = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
fs.mkdirSync(pictures, { recursive: true });

const SCREENS = [
  { name: 'desktop', viewport: { width: 1366, height: 768 }, touch: false },
  { name: 'tablet-upright', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'tablet-sideways', viewport: { width: 1180, height: 820 }, touch: true },
  { name: 'phone', viewport: { width: 375, height: 812 }, touch: true },
];

const failures = [];
const check = (screen, what, passed, detail = '') => {
  console.log(`  ${passed ? 'ok  ' : 'FAIL'} ${what}${passed || !detail ? '' : ' -> ' + detail}`);
  if (!passed) failures.push(`${screen}: ${what}`);
};
const note = (what, value) => console.log(`  note ${what}: ${value}`);
const settle = page => page.waitForTimeout(900);

// a point given as fractions of the 3D view
async function onBody(page, across, down) {
  const box = await page.locator('#c').boundingBox();
  return { x: box.x + box.width * across, y: box.y + box.height * down, box };
}
const marks = page => page.evaluate(() => window.__pm.S.marks.map(mark => ({ kind: mark.kind, intensity: mark.attrs.intensity })));
const viewName = page => page.locator('#orient').innerText();
// back to the top of the page and of the panel list under the pinned body
const toTop = page => page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.layout').scrollTop = 0; });

async function fingers(session, type, points) {
  await session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
}
async function drag(session, from, to, steps = 12) {
  await fingers(session, 'touchStart', from);
  for (let step = 1; step <= steps; step++) {
    await fingers(session, 'touchMove', from.map(([x, y], id) => [x + (to[id][0] - x) * step / steps, y + (to[id][1] - y) * step / steps]));
  }
  await fingers(session, 'touchEnd', []);
}

async function measure(page, screen) {
  const layout = await page.evaluate(() => {
    const shown = element => element.offsetWidth > 0 && element.offsetHeight > 0;
    // fully on screen, and not hidden under anything (such as the pinned body on phones and tablets)
    const inView = selector => {
      const element = document.querySelector(selector), box = element.getBoundingClientRect();
      const there = document.elementFromPoint(box.left + Math.min(box.width / 2, 40), box.top + box.height / 2);
      return box.top >= 0 && box.bottom <= innerHeight && Boolean(there) && (element === there || element.contains(there));
    };
    const controls = [...document.querySelectorAll('button, select, input:not([type=checkbox]):not([type=file]), textarea, label.layer, label.chk')].filter(shown);
    return {
      tall: (document.documentElement.scrollHeight / innerHeight).toFixed(1),
      sideways: document.documentElement.scrollWidth > innerWidth,
      together: ['#c', '#tools', '#qualList', '#undoBtn'].filter(selector => !inView(selector)),
      small: controls.filter(element => Math.min(element.offsetWidth, element.offsetHeight) < 44).length,
      total: controls.length,
    };
  });
  note('page height, in screens', layout.tall);
  check(screen.name, 'body, tools, pain types and Undo all show on the first screen', layout.together.length === 0, 'not showing: ' + layout.together.join(' '));
  if (screen.touch) note('controls smaller than a fingertip (44 px)', `${layout.small} of ${layout.total}`);
  check(screen.name, 'no sideways scrolling', !layout.sideways);

  await page.addScriptTag({ content: axeSource });
  const found = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(rule => `${rule.id} x${rule.nodes.length} (${rule.impact})`));
  note('accessibility faults', found.join(', ') || 'none');
}

// genitals and nipples are hidden until asked for
async function switchChecks(page, screen) {
  const showing = () => page.evaluate(() => window.__pm.B.shown);
  check(screen.name, 'genitals and nipples are hidden at first', !(await showing()) && !(await page.isChecked('#showPrivate')));
  const press = () => screen.touch ? page.tap('#showPrivateRow') : page.click('#showPrivateRow');
  await press();
  check(screen.name, 'the switch shows them', await showing());
  await page.locator('#showPrivateRow').screenshot({ path: path.join(pictures, screen.name + '-switch.png') });
  await press();
  check(screen.name, 'the switch hides them again', !(await showing()));
  await toTop(page);
}

// the four report-accuracy fixes, plus mouse and keyboard use
async function desktopChecks(page, screen) {
  const credits = await page.locator('#notices').textContent();
  check(screen.name, 'credits and licence notices are inside the app', credits.includes('BodyParts3D') && credits.includes('Permission is hereby granted'));
  await page.click('#exClear');
  const patient = await page.evaluate(() => window.__pm.S.patient);
  check(screen.name, 'clearing the example removes its details', !patient.age && !patient.story && !patient.noFlags);

  const chest = await onBody(page, 0.5, 0.36), belly = await onBody(page, 0.5, 0.45);
  await page.mouse.click(chest.x, chest.y);
  await page.mouse.click(chest.x, chest.y);
  let list = await marks(page);
  check(screen.name, 'two clicks of one pain type make one area', list.length === 1, `${list.length} marks`);
  check(screen.name, 'new mark is not rated', list[0]?.intensity === null);
  await page.click('#newAreaBtn');
  await page.mouse.click(belly.x, belly.y);
  list = await marks(page);
  check(screen.name, '"Start a separate area" makes a second mark', list.length === 2, `${list.length} marks`);

  await page.click('#imgBtn');
  const picture = await page.getAttribute('#exImg', 'src');
  fs.writeFileSync(path.join(pictures, 'body-images.png'), Buffer.from(picture.split(',')[1], 'base64'));
  // nothing of the body may touch the side edges of either picture (the hands used to be cut off)
  const touching = await page.evaluate(async source => {
    const image = new Image(); image.src = source; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    const half = image.width / 2, found = [];
    for (const column of [1, half - 2, half + 1, image.width - 2]) {
      const strip = context.getImageData(column, 50, 1, Math.round((image.height - 80) * 0.85)).data;
      for (let index = 0; index < strip.length; index += 4) {
        if (Math.abs(strip[index] - 0xf4) + Math.abs(strip[index + 1] - 0xf6) + Math.abs(strip[index + 2] - 0xf7) > 40) { found.push(column); break; }
      }
    }
    return found;
  }, picture);
  check(screen.name, 'the body pictures show the whole body, hands included', touching.length === 0, 'body touches the edge at x = ' + touching.join(', '));
  await page.click('#mdClose');

  await page.click('[data-tab=prompt]');
  check(screen.name, 'unrated pain has no number in the prompt', !(await page.inputValue('#promptOut')).includes('intensity'));
  await page.fill('#promptOut', 'MY EDIT');
  await page.click('[data-tab=about]');
  await page.click('[data-tab=prompt]');
  check(screen.name, 'hand edits to the prompt are kept', (await page.inputValue('#promptOut')) === 'MY EDIT');

  const start = await onBody(page, 0.2, 0.5);
  const before = await viewName(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(start.x + start.box.height * 0.28, start.y, { steps: 10 });
  await page.mouse.up({ button: 'right' });
  await settle(page);
  check(screen.name, 'right-drag turns the body', (await viewName(page)) !== before);

  const count = (await marks(page)).length;
  await page.locator('#c').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await settle(page);
  note('Ctrl+Z undoes', (await marks(page)).length < count ? 'yes' : 'no (not built yet)');
  await page.click('#saveBtn');
  await page.keyboard.press('Escape');
  note('Esc closes a window', (await page.locator('#modal').isHidden()) ? 'yes' : 'no (not built yet)');
  if (!(await page.locator('#modal').isHidden())) await page.click('#mdClose');
}

async function touchChecks(context, page, screen) {
  const session = await context.newCDPSession(page);
  await page.tap('#exClear');
  await toTop(page);

  const painted_points = () => page.evaluate(() => window.__pm.S.marks.filter(mark => mark.kind === 'area').reduce((sum, mark) => sum + mark.w.filter(value => value > 0.25).length, 0));
  check(screen.name, 'the figure says how to draw', (await page.locator('#drawHint').isVisible()) && (await page.locator('#drawHint').innerText()).includes('Drag a finger'));

  // two fingers landing one after the other on the body must turn it without leaving paint
  const first = await onBody(page, 0.45, 0.36), second = await onBody(page, 0.56, 0.45);
  await fingers(session, 'touchStart', [[first.x, first.y]]);
  await fingers(session, 'touchStart', [[first.x, first.y], [second.x, second.y]]);
  for (let step = 1; step <= 12; step++) await fingers(session, 'touchMove', [[first.x + step * 12, first.y], [second.x + step * 12, second.y]]);
  await fingers(session, 'touchEnd', []);
  await settle(page);
  check(screen.name, 'two fingers landing on the body leave no paint', (await painted_points()) === 0, `${await painted_points()} points`);
  await page.click('[data-view=front]');
  await settle(page);

  const spot = await onBody(page, 0.5, 0.38);
  await page.touchscreen.tap(spot.x, spot.y);
  await settle(page);
  check(screen.name, 'a tap leaves a spot big enough to see', (await painted_points()) >= 12, `${await painted_points()} points`);
  check(screen.name, 'the how-to goes once used', await page.locator('#drawHint').isHidden());
  await toTop(page);
  await page.tap('#undoBtn');
  await page.tap('#undoBtn');
  await page.evaluate(() => window.__pm.S.marks.splice(0));
  await toTop(page);

  // a pencil line carries on while the side of the hand rests on the screen
  const pen = (type, point) => session.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const top = await onBody(page, 0.5, 0.34), palm = await onBody(page, 0.85, 0.7);
  await pen('mousePressed', top);
  await fingers(session, 'touchStart', [[palm.x, palm.y]]);
  for (let step = 1; step <= 10; step++) await pen('mouseMoved', { x: top.x, y: top.y + step * top.box.height * 0.012 });
  await pen('mouseReleased', { x: top.x, y: top.y + top.box.height * 0.12 });
  await fingers(session, 'touchEnd', []);
  await settle(page);
  check(screen.name, 'a resting hand does not stop the pencil', (await painted_points()) > 60, `${await painted_points()} points`);
  await page.evaluate(() => window.__pm.S.marks.splice(0));
  await page.waitForTimeout(700);

  const from = await onBody(page, 0.5, 0.34), to = await onBody(page, 0.5, 0.45);
  await drag(session, [[from.x, from.y]], [[to.x, to.y]]);
  await settle(page);
  const painted = await marks(page);
  check(screen.name, 'one finger paints', painted.length === 1 && painted[0].kind === 'area', `${painted.length} marks`);

  const left = await onBody(page, 0.15, 0.5), right = await onBody(page, 0.35, 0.6);
  const slide = left.box.height * 0.3;
  const before = await viewName(page);
  await drag(session, [[left.x, left.y], [right.x, right.y]], [[left.x + slide, left.y], [right.x + slide, right.y]]);
  await settle(page);
  check(screen.name, 'two fingers turn the body', (await viewName(page)) !== before);
  check(screen.name, 'turning adds no marks', (await marks(page)).length === painted.length, `${(await marks(page)).length} marks`);

  // where the body is pinned at the top, it makes room while you type in a panel
  if (screen.viewport.width <= 900) {
    const bodyShare = () => page.evaluate(() => document.querySelector('.viewer').offsetHeight / document.querySelector('.layout').clientHeight);
    const pinned = await bodyShare();
    await page.tap('[data-tab=about]');
    await page.tap('[data-p=story]');
    await page.waitForTimeout(300);
    const typing = await bodyShare();
    check(screen.name, 'the body makes room while typing', typing < 0.35 && typing < pinned, `body is ${Math.round(typing * 100)}% of the space`);
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    check(screen.name, 'the body comes back after typing', Math.abs((await bodyShare()) - pinned) < 0.02);
  }
}

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  for (const screen of SCREENS) {
    console.log(`\n${screen.name} ${screen.viewport.width}x${screen.viewport.height}`);
    const context = await browser.newContext({ viewport: screen.viewport, hasTouch: screen.touch, isMobile: screen.touch, colorScheme: 'dark' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // the single file must work with no internet, so every web request is refused and listed
    const asked = new Set();
    await context.route(/^https?:/, route => { asked.add(new URL(route.request().url()).host); return route.abort(); });
    try {
      await page.goto(appUrl);
      await page.waitForFunction(() => window.__pm && document.querySelector('#loading').hidden, null, { timeout: 90000 });
      await page.waitForTimeout(1500);
      check(screen.name, 'starts with no internet', true);
      check(screen.name, 'contacts nobody on the internet', asked.size === 0, [...asked].join(', '));
      check(screen.name, 'picking helper is working', await page.evaluate(() => Boolean(window.__pm.B.skin.geometry.boundsTree)));
      await page.screenshot({ path: path.join(pictures, screen.name + '.png') });
      await measure(page, screen);
      await switchChecks(page, screen);
      if (screen.touch) await touchChecks(context, page, screen);
      else await desktopChecks(page, screen);
    } catch (error) {
      check(screen.name, 'test run finished', false, error.message.split('\n')[0]);
    }
    check(screen.name, 'no page errors', errors.length === 0, errors.join(' | '));
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`\nPictures: ${pictures}`);
console.log(failures.length ? `${failures.length} check(s) failed` : 'All checks passed');
process.exit(failures.length ? 1 : 0);
