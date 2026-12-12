import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, begin, walk, checkStory, layers, standalone } from '../src/story.ts';
const story = (lang) =>
  normalize(JSON.parse(readFileSync(new URL('../Godot/story-' + lang + '.json', import.meta.url))));
for (const language of ['sk', 'en'])
  test('three sample endings in ' + language, () => {
    const s = story(language),
      stats = checkStory(s);
    assert.deepEqual(stats.endings.sort(), ['s5', 's6', 's7']);
    assert.deepEqual(stats.dead, []);
    assert.deepEqual(stats.unreachable, []);
    assert.deepEqual(stats.blocked, []);
    assert.deepEqual(stats.traps, []);
    for (const [path, end] of [
      [[0, 0, 0], 's5'],
      [[1, 0, 1], 's6'],
      [[1, 0, 2], 's7'],
    ]) {
      let cursor = begin(s);
      for (const index of path) cursor = walk(s, cursor, index);
      assert.equal(cursor.at, end);
    }
  });
test('a locked choice cannot be forced and walking does not mutate prior states', () => {
  const s = story('en'),
    a = begin(s),
    b = walk(s, a, 1),
    c = walk(s, b, 0);
  assert.deepEqual(c.flags, ['light']);
  assert.deepEqual(b.flags, []);
  assert.throws(() => walk(s, c, 0));
});
test('cycle without an ending is a trap', () => {
  const s = story('en');
  s.nodes[0].choices = [{ to: 's1', label: 'again', give: '', require: '' }];
  const r = checkStory(s);
  assert.deepEqual(r.traps, ['s1']);
  assert.equal(r.unreachable.length, 6);
  assert.deepEqual(r.dead, []);
});
test('audit checks inventories independently', () => {
  const s = story('en');
  s.nodes[3].choices = s.nodes[3].choices.slice(0, 1);
  const stats = checkStory(s);
  assert.deepEqual(stats.dead, ['s4']);
  assert.ok(stats.traps.includes('s4'));
  assert.ok(stats.endings.includes('s5'));
});
test('an unreachable requirement is flagged even if another exit is valid', () => {
  const s = story('sk');
  s.nodes[3].choices[0].require = 'missing';
  assert.deepEqual(checkStory(s).blocked, ['s4']);
});
test('every node appears once including cycles and disconnected scenes', () => {
  const s = story('en');
  s.nodes.push({ id: 's8', title: 'new', text: '', choices: [] });
  assert.deepEqual(
    layers(s)
      .flat()
      .map((x) => x.id)
      .sort(),
    s.nodes.map((x) => x.id).sort()
  );
});
test('rejects unknown targets, duplicate ids, invalid flags and bad sizes', () => {
  for (const bad of [
    (s) => (s.nodes[0].choices[0].to = 's64'),
    (s) => (s.start = 's900'),
    (s) => (s.nodes[0].id = 's2'),
    (s) => (s.title = ''),
    (s) => (s.nodes[0].text = 'x'.repeat(1801)),
    (s) => (s.nodes[2].choices[1].give = 'bad key'),
  ]) {
    const s = story('sk');
    bad(s);
    assert.throws(() => normalize(s));
  }
});
test('standalone escapes script boundaries and retains the text', () => {
  const s = story('sk');
  s.nodes[0].text = '</script><div>text & "comment"</div>';
  const html = standalone(s, true),
    payload = html.split('id="story">')[1].split('</script>')[0];
  assert.ok(!payload.includes('<'));
  assert.deepEqual(JSON.parse(payload), s);
});
