import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { listen } from '../scripts/serve.mjs';
let browser, server, url;
before(async () => {
  server = await listen(0);
  url = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch({
    channel: process.env.CHANNEL || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => {
  await browser?.close();
  server?.close();
});
async function open(t, width = 1280, height = 800, lang = 'en', mobile = width < 960, prepare) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    locale: lang === 'sk' ? 'sk-SK' : 'en-US',
  });
  const faults = [];
  page.on('pageerror', (err) => faults.push(err.message));
  page.on('request', (req) => {
    if (
      !req.url().startsWith(url) &&
      !req.url().startsWith('data:') &&
      !req.url().startsWith('blob:') &&
      req.url() !== 'about:blank'
    )
      faults.push(req.url());
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(faults, []);
  });
  page.setDefaultTimeout(7500);
  if (prepare) await prepare(page);
  await page.goto(url + '?lang=' + lang);
  await page.waitForSelector('body[data-ready=true]');
  await page.evaluate(() => document.fonts.ready);
  await fits(page);
  return page;
}
async function fits(page) {
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('button,select,input,h1')]
      .filter((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1)
      .map((e) => e.id || e.textContent)
  );
  assert.deepEqual(overflow, []);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    page.viewportSize().width
  );
}
async function save(page, selector, extension) {
  const [event] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  assert.ok(event.suggestedFilename().endsWith(extension));
  const buffer = await readFile(await event.path());
  assert.ok(buffer.length > 0);
  return buffer;
}
async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((el, n) => {
    el.value = n;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('chart, shortest visible choices and a rewind to the kiosk', async (t) => {
  const page = await open(t);
  assert.equal(await page.locator('.node').count(), 7);
  await page.locator('[data-id=s1]').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('#section'), 'The kiosk');
  await page.selectOption('#route', { label: 'Ending · Into the light' });
  assert.match(await page.textContent('#route-note'), /2 → 1 → 1/);
  assert.equal(await page.locator('.node.on-path').count(), 4);
  const txt = (await save(page, '#report', '.txt')).toString();
  assert.match(txt, /--route=2,1,1/);
  await page.click('#run-route');
  assert.equal(await page.textContent('#page h2'), 'Into the light');
  await page.keyboard.press('Backspace');
  assert.equal(await page.locator('.pick').count(), 2);
  assert.match(await page.textContent('.pick:first-of-type'), /Follow the beam/);
  await page.click('#journal');
  await page.locator('.pick').last().click();
  assert.equal(await page.textContent('#page h2'), 'Pier three');
  assert.equal(await page.locator('.inventory').count(), 0);
  await page.keyboard.press('1');
  assert.equal(await page.textContent('#page h2'), 'The kiosk');
  await page.click('#play');
  await page.keyboard.press('1');
  assert.equal(await page.locator('#reader>*').count(), 0);
});
test('reorder, real edits, unusable flags, undo and JSON roundtrip', async (t) => {
  const p = await open(t);
  await p.click('[data-up="1"]');
  assert.equal(await p.inputValue('[data-label="0"]'), 'Walk to the lighthouse');
  await p.click('#undo');
  assert.equal(await p.inputValue('[data-label="0"]'), 'Buy a ticket');
  await p.click('[data-id=s4]');
  await p.fill('[data-require="0"]', 'unknown');
  await p.locator('[data-require="0"]').blur();
  assert.match(await p.textContent('#audit'), /Unusable choice/);
  await p.click('#undo');
  await p.click('#add');
  await p.fill('#section', 'The wharf');
  await p.locator('#section').blur();
  const bytes = await save(p, '#json', '.json');
  const data = JSON.parse(bytes.toString());
  assert.equal(data.nodes.at(-1).title, 'The wharf');
  await p.click('#new');
  assert.equal(await p.locator('.node').count(), 1);
  await p.setInputFiles('#file', {
    name: 'story.json',
    mimeType: 'application/json',
    buffer: bytes,
  });
  await p.waitForSelector('[data-id=s8]');
  await p.reload();
  await p.waitForSelector('[data-id=s8]');
  assert.equal(await p.locator('[data-id=s8] b').textContent(), 'The wharf');
});
test('offline HTML after minification preserves text, gated choice numbers and bookmarks', async (t) => {
  const p = await open(t, 390, 825, 'sk');
  const custom = '<script>globalThis.wasRun=1</script><img src=x>';
  await p.fill('#text', custom);
  await p.locator('#text').blur();
  const html = (await save(p, '#html', '.html')).toString();
  assert.ok(!html.includes(custom));
  await p.goto('about:blank');
  await p.setContent(html);
  assert.equal(await p.textContent('#page p'), custom);
  assert.equal(await p.evaluate(() => globalThis.wasRun), undefined);
  await p.tap('.pick:nth-of-type(2)');
  await p.tap('.pick');
  assert.equal(await p.locator('.pick').count(), 2);
  await p.tap('#mark');
  await p.tap('#again');
  await p.tap('#load-mark');
  assert.match(await p.textContent('.inventory'), /light/);
  await p.tap('.pick:nth-of-type(2)');
  assert.equal(await p.textContent('#page h2'), 'Ozvena');
  await fits(p);
});
test('marker restores its own branch and reader shortcuts leave the editor intact', async (t) => {
  const p = await open(t, 1090, 725);
  await p.click('#play');
  for (const key of ['2', '1', 'b', 'r', '1', '1']) await p.keyboard.press(key);
  assert.match(await p.textContent('.inventory'), /token/);
  await p.keyboard.press('l');
  assert.match(await p.textContent('.inventory'), /light/);
  await p.keyboard.press('j');
  assert.equal(await p.locator('.pick').count(), 3);
  await p.keyboard.press('Escape');
  await p.keyboard.press('1');
  assert.equal(await p.textContent('#page h2'), 'Into the light');
  await p.click('#play');
  await p.click('#play');
  assert.equal(await p.locator('#load-mark').isDisabled(), true);
});
test('touch on a narrow phone, reduced motion and scene preview', async (t) => {
  const p = await open(t, 320, 640, 'sk', true, (page) =>
    page.emulateMedia({ reducedMotion: 'reduce' })
  );
  await p.tap('[data-id=s6]');
  assert.equal(await p.inputValue('#section'), 'Za svetlom');
  await p.tap('#test-scene');
  assert.equal(await p.textContent('#page h2'), 'Za svetlom');
  assert.equal(await p.locator('#reader.still').count(), 1);
  await p.tap('#large');
  await p.tap('#back');
  await p.tap('#journal');
  await p.locator('.pick').nth(1).tap();
  assert.equal(await p.locator('.inventory').count(), 0);
  assert.equal(await p.locator('#large').getAttribute('aria-pressed'), 'true');
  await fits(p);
  await p.tap('#play');
  await fits(p);
});
test('a locked screen is reported separately from an ending and invalid imports preserve the draft', async (t) => {
  const p = await open(t, 825, 390, 'en', true);
  const json = JSON.parse((await save(p, '#json', '.json')).toString());
  json.nodes[0].choices.forEach((choice) => (choice.require = 'missing'));
  await p.setInputFiles('#file', {
    name: 'locked.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  });
  await p.waitForFunction(() =>
    document.querySelector('#audit').textContent.includes('Unreachable')
  );
  await p.tap('#play');
  assert.match(await p.textContent('#page strong'), /locked/);
  await p.tap('#play');
  await p.setInputFiles('#file', {
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await p.waitForSelector('.notice-toast');
  assert.equal(await p.locator('.node').count(), 7);
  assert.match(await p.textContent('.notice-toast'), /Invalid/);
  await fits(p);
});
test('playing an intermediate scene retains the inventory from the selected route', async (t) => {
  const p = await open(t);
  await p.selectOption('#route', { label: 'Ending · Into the light' });
  await p.click('[data-id=s4]');
  await p.click('#test-scene');
  assert.match(await p.textContent('.inventory'), /light/);
  assert.doesNotMatch(await p.textContent('.inventory'), /token/);
  await p.keyboard.press('1');
  assert.equal(await p.textContent('#page h2'), 'Into the light');
});
