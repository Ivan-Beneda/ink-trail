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

test('changing the viewport preserves keyboard navigation in a rerendered scene graph', async (t) => {
  const p = await open(t);
  await p.focus('[data-id=s1]');
  await p.keyboard.press('ArrowDown');
  await p.setViewportSize({ width: 980, height: 870 });
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 's2');
  await p.keyboard.press('Enter');
  assert.equal(await p.inputValue('#section'), 'The kiosk');
});

test('both language directions replay all five signal endings. Language changes keep the same bookmark, flags and journal', async (t) => {
  for (const lang of ['sk', 'en']) {
    const p = await open(t, 1280, 790, lang);
    const read = async (code) =>
      JSON.parse(
        await readFile(new URL('../Godot/story-signal-' + code + '.json', import.meta.url))
      );
    const book = await read(lang),
      twin = await read(lang === 'sk' ? 'en' : 'sk');
    const heading = (s, id) => s.nodes.find((n) => n.id === id).title;
    await p.click('#signal');
    await p.click('#play');
    assert.equal(await p.textContent('#page h2'), heading(book, 's21'));
    for (const [id, path] of Object.entries({
      s33: '1131',
      s34: '1132',
      s35: '1133',
      s36: '3131',
      s37: '11121',
    })) {
      await p.keyboard.press('r');
      for (const digit of path) await p.keyboard.press(digit);
      assert.equal(await p.textContent('#page h2'), heading(book, id));
      await p.keyboard.press('t');
      assert.equal(await p.textContent('#page h2'), heading(twin, id));
      await p.keyboard.press('t');
    }
    for (const key of ['r', '2', '1', 'b', 'r', 'p', 't', 'l']) await p.keyboard.press(key);
    assert.equal(await p.textContent('#page h2'), heading(twin, 's27'));
    assert.ok((await p.textContent('.opposite h3')).includes(heading(book, 's27')));
    assert.match(await p.textContent('.inventory'), /light/);
    assert.ok(await p.locator('#reader.station.illuminated').count());
    await p.keyboard.press('j');
    await p.keyboard.press('t');
    await p.locator('.pick').last().click();
    assert.equal(await p.textContent('#page h2'), heading(book, 's21'));
    assert.equal(await p.locator('.inventory').count(), 0);
    await p.keyboard.press('l');
    assert.equal(await p.textContent('#page h2'), heading(book, 's27'));
  }
});

test('touch authoring, gap navigation, undo and PO exchange preserve source work and reject incompatible imports', async (t) => {
  const p = await open(t, 320, 680, 'sk', true);
  await p.tap('#signal');
  const source = (await save(p, '#json', '.json')).toString();
  await p.tap('#translate');
  const body = p.locator('[data-context="s21/body"]');
  const original = await body.inputValue();
  const po = await save(p, '#edition-po', '.po');
  const json = await save(p, '#edition-json', '.json');
  await fits(p);
  await body.fill('');
  await p.tap('#edition-next');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.context), 's21/body');
  assert.ok(await p.isDisabled('#edition-html'));
  await p.tap('#edition-undo');
  assert.equal(await body.inputValue(), original);
  await p.tap('#edition-empty');
  assert.ok(await p.isDisabled('#edition-preview'));
  const load = (name, buffer) =>
    p.setInputFiles('#edition-file', { name, mimeType: 'application/octet-stream', buffer });
  await load('story.po', po);
  await p.waitForFunction(() => document.querySelector('#edition-progress').value === 67);
  assert.equal(await body.inputValue(), original);
  const broken = JSON.parse(json);
  broken.nodes[0].choices[0].require = 'gate';
  await load('bad.json', Buffer.from(JSON.stringify(broken)));
  await p.waitForSelector('#edition-message.issue');
  assert.equal(await body.inputValue(), original);
  assert.ok(json.equals(await save(p, '#edition-json', '.json')));
  await p.tap('#edition-empty');
  await load('translation.json', json);
  await p.waitForFunction(() => document.querySelector('#edition-progress').value === 67);
  await p.selectOption('#edition-scene', 's27');
  await p.tap('#edition-preview');
  assert.match(await p.textContent('.inventory'), /light/);
  await p.tap('#read-language');
  assert.equal(await p.textContent('#page h2'), 'Lamps in the mist');
  await p.tap('#large');
  await fits(p);
  await p.tap('#play');
  assert.equal(await p.inputValue('#edition-scene'), 's27');
  await p.tap('#translate');
  assert.equal((await save(p, '#json', '.json')).toString(), source);
});

test('standalone bilingual HTML never executes translated prose, even after minification and a language switch', async (t) => {
  const p = await open(t, 390, 844, 'sk', true);
  await p.tap('#signal');
  await p.tap('#translate');
  const sentence =
    '</script><script>window.executed = true</script><img src=x onerror="window.executed=true">\\\n🌘';
  await p.fill('[data-context="s21/body"]', sentence);
  const html = (await save(p, '#edition-html', '.html')).toString();
  assert.ok(!html.includes(sentence));
  await p.goto('about:blank');
  await p.setContent(html);
  await p.tap('#read-language');
  assert.equal(await p.textContent('#page p'), sentence);
  assert.equal(await p.evaluate(() => window.executed), undefined);
  await p.tap('#read-both');
  await fits(p);
  await p.locator('.pick').nth(1).tap();
  await p.locator('.pick').first().tap();
  await p.tap('#mark');
  await p.tap('#again');
  await p.tap('#read-language');
  await p.tap('#load-mark');
  assert.equal(await p.textContent('#page h2'), 'Svetlá v hmle');
  assert.match(await p.textContent('.inventory'), /light/);
});

test('a changed source phrase leaves a single review gap, and a reload does not persist the target', async (t) => {
  const p = await open(t, 1120, 830);
  await p.click('#translate');
  await p.fill('[data-context="s1/title"]', 'Náš nový titul');
  await p.click('#translate');
  await p.fill('#text', 'A new sentence.');
  await p.locator('#text').blur();
  await p.click('#translate');
  assert.equal(await p.inputValue('[data-context="s1/title"]'), 'Náš nový titul');
  assert.equal(await p.inputValue('[data-context="s1/body"]'), '');
  assert.equal(await p.locator('#edition-progress').getAttribute('value'), '23');
  await p.reload();
  await p.click('#translate');
  assert.equal(await p.inputValue('[data-context="s1/title"]'), '');
  assert.equal(await p.locator('#edition-progress').getAttribute('value'), '0');
});

test('direct reading links leave existing local drafts untouched and start with no storage calls', async (t) => {
  const p = await open(t, 390, 844, 'sk', true);
  await p.fill('#title', 'Rukopis');
  await p.locator('#title').blur();
  const saved = await p.evaluate(() => localStorage.getItem('ib.ink.1.sk'));
  await p.addInitScript(() => {
    window.storageCalls = [];
    for (const method of ['getItem', 'setItem', 'removeItem', 'clear']) {
      const current = Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        window.storageCalls.push(method);
        return current.apply(this, args);
      };
    }
  });
  await p.goto(url + '?lang=sk&book=signal');
  assert.equal(await p.textContent('#page h2'), 'Posledná služba');
  await p.tap('#read-language');
  assert.equal(await p.inputValue('#title'), 'Eleven Minutes');
  for (const key of ['2', '1', 'b', 'r', 'l']) await p.keyboard.press(key);
  await fits(p);
  assert.deepEqual(await p.evaluate(() => window.storageCalls), []);
  await p.tap('#play');
  assert.equal(await p.inputValue('#title'), 'Rukopis');
  assert.deepEqual(await p.evaluate(() => window.storageCalls), ['getItem']);
  assert.equal(await p.evaluate(() => localStorage.getItem('ib.ink.1.sk')), saved);
  await p.goto(url + '?lang=en&book=ferry&view=parallel');
  assert.equal(await p.textContent('#page h2'), 'Pier three');
  assert.match(await p.textContent('.opposite h3'), /Mólo/);
  assert.deepEqual(await p.evaluate(() => window.storageCalls), []);
});
