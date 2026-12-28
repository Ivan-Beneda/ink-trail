import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { normalize, checkStory, visibleRoute, standalone } from '../src/story.ts';
import { paired, compatible, translate, segments, keep, valid } from '../src/edition.ts';
import { maxBytes, catalogue, readCatalogue } from '../src/catalogue.ts';

function sample(lang = 'en', signal = false) {
  const file = '../Godot/story-' + (signal ? 'signal-' : '') + lang + '.json';
  return normalize(JSON.parse(readFileSync(new URL(file, import.meta.url))));
}

test('two languages, two stories and eight reachable endings share the exact same playable graph', () => {
  for (const [signal, count, states, endings] of [
    [false, 24, 9, 3],
    [true, 67, 177, 5],
  ]) {
    for (const lang of ['sk', 'en']) {
      const source = sample(lang === 'en' ? 'sk' : 'en', signal),
        target = sample(lang, signal);
      const values = paired(source, target);
      assert.equal(values.size, count);
      const po = catalogue(source, values, lang);
      const { values: read, counts } = readCatalogue(po, source, new Map(), lang);
      assert.equal(counts.loaded, count);
      assert.deepEqual(translate(source, read), target);
      const audit = checkStory(source);
      assert.equal(audit.states, states);
      assert.equal(audit.endings.length, endings);
      assert.deepEqual(
        [audit.unreachable, audit.dead, audit.traps, audit.blocked],
        [[], [], [], []]
      );
      assert.deepEqual(checkStory(target), audit);
      for (const { steps } of audit.cases) {
        const choices = steps.slice(1).map((s) => s.visible);
        assert.deepEqual(visibleRoute(source, choices), visibleRoute(target, choices));
      }
    }
  }
});

test('new story gives each ending a reproducible visible-choice route', () => {
  for (const lang of ['sk', 'en']) {
    const source = sample(lang, true);
    for (const [id, numbers] of Object.entries({
      s33: [1, 1, 3, 1],
      s34: [1, 1, 3, 2],
      s35: [1, 1, 3, 3],
      s36: [3, 1, 3, 1],
      s37: [1, 1, 1, 2, 1],
    }))
      assert.equal(visibleRoute(source, numbers).at(-1).at, id);
  }
});

test('scene order may differ, but structure and choice conditions must agree', () => {
  const a = sample('en'),
    b = sample('sk');
  b.nodes.reverse();
  assert.ok(compatible(a, b));
  assert.deepEqual(translate(a, paired(a, b)), sample('sk'));
  for (const change of [
    (s) => (s.start = 's2'),
    (s) => (s.nodes[0].id = 's99'),
    (s) => s.nodes.pop(),
    (s) => s.nodes[0].choices.reverse(),
    (s) => s.nodes[0].choices.pop(),
    (s) => (s.nodes[0].choices[0].require = 'new'),
    (s) => (s.nodes[0].choices[0].give = 'new'),
    (s) => (s.nodes[0].choices[0].to = 's3'),
    (s) => (s.nodes[0].text = ''),
  ]) {
    const other = sample('sk');
    change(other);
    assert.equal(compatible(a, other), false);
    assert.throws(() => paired(a, other), /structure/);
    if (other.nodes.length === 7 && other.start !== 's99')
      assert.throws(() => standalone(a, false, other));
  }
});

test('source edits only invalidate contexts for changed text and conditions', () => {
  const a = sample('en'),
    values = paired(a, sample('sk'));
  const b = structuredClone(a);
  b.nodes[0].text += '…';
  b.nodes[1].choices[0].give = 'coin';
  const carried = keep(a, b, values);
  assert.equal(carried.size, values.size - 2);
  assert.ok(!carried.has('s1/body'));
  assert.ok(carried.has('s2/title'));
  assert.throws(() => translate(b, carried), /unfinished/);
  assert.equal(translate(b, carried, true).nodes[0].text, b.nodes[0].text);
  assert.deepEqual(a, sample('en'));
  assert.deepEqual(values, paired(a, sample('sk')));
});

test('context separates repeated lines, keeps empty passages out of metadata and supports rewrapped messages', () => {
  const a = sample('en');
  a.nodes[0].text = '';
  a.nodes[0].title = a.nodes[1].title = 'Same title';
  const rows = segments(a);
  assert.ok(!rows.some((r) => r.key === 's1/body'));
  const po = [
    '\uFEFF# comment',
    'msgid ""',
    'msgstr ""',
    '"Language: sk_SK\\n"',
    '',
    '#. comment',
    'msgctxt "s1/title"',
    'msgid ""',
    '"Same "',
    '"title"',
    'msgstr "Vlak"',
    '',
    '# | previous',
    'msgctxt "s2/title"',
    'msgid "Same title"',
    'msgstr ""',
    '"Druhý\\n"',
    '"riadok\\t\\"🍃\\" \\\\"',
    '',
    '#~ msgctxt "s1/title"',
    '#~ msgid "Same title"',
    '#~ msgstr "Ignored"',
  ].join('\r\n');
  const { values, counts } = readCatalogue(po, a, new Map(), 'sk');
  assert.equal(counts.loaded, 2);
  assert.equal(values.get('s1/title'), 'Vlak');
  assert.equal(values.get('s2/title'), 'Druhý\nriadok\t"🍃" \\');
  const copy = readCatalogue(catalogue(a, values, 'sk'), a, new Map(), 'sk');
  assert.deepEqual(copy.values, values);
  assert.equal(copy.counts.empty, rows.length - 2);
});

test('atomic merge reports stale, fuzzy, empty and unknown translations without losing a review', () => {
  const a = sample('en'),
    values = paired(a, sample('sk'));
  const lines = segments(a)
    .slice(0, 5)
    .map((row, i) =>
      [
        i === 1 ? '#, c-format, fuzzy' : '# reviewed',
        'msgctxt ' + JSON.stringify(i === 2 ? 'old/title' : row.key),
        'msgid ' + JSON.stringify(i === 3 ? 'outdated' : row.source),
        'msgstr ' + JSON.stringify(i === 4 ? '' : 'Zmena'),
      ].join('\n')
    );
  const merged = readCatalogue(lines.join('\n\n'), a, values, 'sk');
  assert.deepEqual(merged.counts, { loaded: 1, empty: 1, fuzzy: 1, stale: 1, unknown: 1 });
  assert.deepEqual(merged.values, new Map([...values, ['story/title', 'Zmena']]));
  assert.deepEqual(values, paired(a, sample('sk')));
});

test('malformed, unsupported, duplicated and stale-language input cannot modify drafts', () => {
  const story = sample('en'),
    values = paired(story, sample('sk'));
  const po = catalogue(story, values, 'sk');
  for (const [corrupt, pattern] of [
    [po + po, /duplicate/],
    [po.replace('UTF-8', 'ISO-8859-1'), /encoding/],
    [po.replace('Language: sk', 'Language: en'), /language/],
    [po.replace('msgstr ""', 'msgstr[0] ""'), /plural/],
    [po.replace('msgstr ""', 'msgstr "\\x90"'), /escape/],
    [po.replace('msgstr ""', 'msgid ""'), /syntax/],
    [po.replace(/msgctxt "story\/title"/, ''), /context/],
    [po.replace('Posledný prívoz', 'a'.repeat(81)), /text/],
    [po + 'not gettext', /syntax/],
    ['a'.repeat(maxBytes + 1), /size/],
    ['č'.repeat(maxBytes / 2 + 1), /size/],
    [po + 'msgctxt "story/title"\nmsgid "Other"\nmsgstr "Koniec"', /duplicate/],
  ]) {
    assert.throws(() => readCatalogue(corrupt, story, values, 'sk'), pattern);
    assert.deepEqual(values, paired(story, sample('sk')));
  }
  const heading = segments(story)[1];
  assert.ok(valid(heading, '🌲'.repeat(32)));
  for (const other of ['\0', '\ud800', '\udfff', '   ', '🌲'.repeat(33)])
    assert.equal(valid(heading, other), false);
});

test('full 64-scene file with maximum labels, passage lengths and six choices per scene exports intact', () => {
  const a = normalize({
    title: 'ž'.repeat(80),
    start: 's1',
    nodes: Array.from({ length: 64 }, (_, i) => ({
      id: 's' + (i + 1),
      title: 'ň'.repeat(64),
      text: '界'.repeat(1800),
      choices: Array.from({ length: 6 }, () => ({
        label: 'ž'.repeat(96),
        to: 's1',
        give: '',
        require: '',
      })),
    })),
  });
  const values = paired(a, a),
    po = catalogue(a, values, 'en');
  assert.equal(values.size, 513);
  assert.ok(new TextEncoder().encode(po).length < maxBytes);
  assert.deepEqual(translate(a, readCatalogue(po, a, new Map(), 'en').values), a);
});
