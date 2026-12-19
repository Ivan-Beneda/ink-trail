import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, checkStory, visibleRoute, routeReport } from '../src/story.ts';
const story = (lang) =>
  normalize(JSON.parse(readFileSync(new URL('../Godot/story-' + lang + '.json', import.meta.url))));
for (const lang of ['en', 'sk'])
  test('each shortest displayed path replays in ' + lang, () => {
    const s = story(lang);
    const audit = checkStory(s);
    assert.equal(audit.paths.size, 7);
    assert.deepEqual(audit.cases.map((item) => item.steps.at(-1).at).sort(), ['s5', 's6', 's7']);
    for (const [id, path] of audit.paths) {
      assert.deepEqual(
        visibleRoute(
          s,
          path.slice(1).map((step) => step.visible)
        ),
        path
      );
      assert.equal(path.at(-1).at, id);
    }
    assert.deepEqual(
      audit.paths
        .get('s6')
        .slice(1)
        .map((step) => step.visible),
      [2, 1, 1]
    );
    assert.equal(audit.paths.get('s6').at(-1).choice, 1);
    assert.ok(routeReport(s, lang === 'sk').includes('--route=2,1,1'));
  });
test('blocked visible ordinals never open a hidden choice', () => {
  const s = story('en');
  for (const route of [[2, 1, 3], [1, 1, 3], [1, 1, 1, 1], [-1], [0], [1.5], [NaN]])
    assert.throws(() => visibleRoute(s, route));
  assert.equal(visibleRoute(s, [2, 1, 2]).at(-1).at, 's7');
});
test('screens with a working and a locked inventory have separate witnesses', () => {
  const s = story('en');
  s.nodes[3].choices.length = 1;
  const result = checkStory(s);
  assert.deepEqual(result.cases.find((item) => item.kind === 'locked').steps.at(-1).flags, [
    'light',
  ]);
  assert.ok(result.cases.some((item) => item.kind === 'ending' && item.steps.at(-1).at === 's5'));
  assert.ok(routeReport(s).includes('LOCKED'));
});
test('a cycle and a genuine ending are distinct even at the opening', () => {
  const s = story('en');
  s.nodes[0].choices = [{ to: 's1', give: '', require: '', label: 'again' }];
  const { cases } = checkStory(s);
  assert.equal(cases[0].kind, 'trapped');
  assert.equal(cases[0].steps.length, 1);
  assert.ok(routeReport(s).includes('UNREACHABLE'));
  s.nodes[0].choices = [];
  assert.equal(checkStory(s).cases[0].kind, 'ending');
  assert.doesNotMatch(routeReport(s), /--route=/);
});
test('an inventory-changing loop is included in the shortest path', () => {
  const s = story('sk');
  s.nodes[0].choices = [
    { to: 's1', give: 'ticket', require: '', label: 'take' },
    { to: 's7', require: 'ticket', give: '', label: 'go' },
  ];
  const audit = checkStory(s);
  assert.deepEqual(audit.paths.get('s7'), visibleRoute(s, [1, 2]));
  assert.match(routeReport(s, true), /--route=1,2/);
});
test('a dense cyclic graph keeps just one test per scene and outcome', () => {
  const s = story('en');
  const labels = 'abcdefgh';
  s.nodes = Array.from({ length: 64 }, (_, i) => ({
    id: 's' + (i + 1),
    title: 'Loop ' + i,
    text: '',
    choices: [
      { to: 's' + (((i + 1) % 64) + 1), give: '', require: '', label: 'again' },
      { to: 's' + (i + 1), give: labels[i % 8], require: '', label: 'take' },
    ],
  }));
  const check = checkStory(normalize(s));
  assert.equal(check.states, 64 * 256);
  assert.equal(check.cases.length, 64);
  assert.equal(check.paths.size, 64);
});
