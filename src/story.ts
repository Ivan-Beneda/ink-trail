import { compatible } from './edition.ts';
import { mountReader, readerLayout } from './reader.ts';
export type Choice = { label: string; to: string; require: string; give: string };
export type Scene = { id: string; title: string; text: string; choices: Choice[] };
export type Story = { title: string; start: string; nodes: Scene[] };
export type Session = { at: string; flags: string[] };
function line(v: unknown, limit: number, optional = false): string {
  if (
    typeof v !== 'string' ||
    (!optional && !v.trim()) ||
    v.length > limit ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)
  )
    throw Error('text');
  return v;
}
const id = (s: unknown) => {
  if (typeof s !== 'string' || !/^s[1-9][0-9]{0,5}$/.test(s)) throw Error('identifier');
  return s;
};
export function normalize(input: unknown): Story {
  if (!input || typeof input !== 'object') throw Error('file');
  const { title, start, nodes } = input as Story;
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > 64) throw Error('count');
  const flags = new Set<string>(),
    ids = new Set<string>();
  function flag(s: unknown) {
    if (s === '') return '';
    if (typeof s !== 'string' || !/^[a-z][a-z0-9_]{0,19}$/.test(s)) throw Error('flag');
    flags.add(s);
    if (flags.size > 8) throw Error('flags');
    return s;
  }
  const list = nodes.map((n) => {
    if (!n || ids.has(id(n.id))) throw Error('duplicate');
    ids.add(n.id);
    if (!Array.isArray(n.choices) || n.choices.length > 6) throw Error('choices');
    return {
      id: n.id,
      title: line(n.title, 64),
      text: line(n.text, 1800, true),
      choices: n.choices.map((c) => ({
        label: line(c.label, 96),
        to: id(c.to),
        require: flag(c.require),
        give: flag(c.give),
      })),
    };
  });
  if (!ids.has(id(start)) || list.some((n) => n.choices.some((c) => !ids.has(c.to))))
    throw Error('link');
  return { title: line(title, 80), start, nodes: list };
}
export const begin = (story: Story): Session => ({ at: story.start, flags: [] });
export function walk(story: Story, s: Session, idx: number): Session {
  const edge = story.nodes.find((n) => n.id === s.at)?.choices[idx];
  if (!edge || (edge.require && !s.flags.includes(edge.require))) throw Error('locked');
  return {
    at: edge.to,
    flags: edge.give ? [...new Set([...s.flags, edge.give])].sort() : [...s.flags],
  };
}
export type Step = Session & { choice?: number; visible?: number };
export type Rehearsal = { kind: 'ending' | 'locked' | 'trapped'; steps: Step[] };
export function visibleRoute(story: Story, numbers: number[]): Step[] {
  const trail: Step[] = [begin(story)];
  for (const visible of numbers) {
    const state = trail.at(-1)!;
    if (!Number.isInteger(visible) || visible < 1) throw Error('choice');
    const choice = story.nodes
      .find((node) => node.id === state.at)!
      .choices.map((edge, index) => ({ edge, index }))
      .filter(({ edge }) => !edge.require || state.flags.includes(edge.require))[
      visible - 1
    ]?.index;
    if (choice === undefined) throw Error('choice');
    trail.push({ ...walk(story, state, choice), visible, choice });
  }
  return trail;
}
export function checkStory(story: Story) {
  // A scene may have a route out with one inventory and be trapped with another.
  const key = (s: Session) => s.at + ':' + s.flags.join(',');
  const todo = [begin(story)],
    visited = new Set<string>([key(todo[0])]);
  // Keep a single shortest, playable witness per state. Retain all reverse
  // edges separately for the reachability pass, including same-state cycles.
  const source = new Map<string, { prior: number; choice: number; visible: number }>();
  const nodes = new Map(story.nodes.map((n) => [n.id, n])),
    reached = new Set<string>(),
    taken = new Set<string>();
  const parents = new Map<string, string[]>(),
    ending: string[] = [],
    dead = new Set<string>();
  for (let i = 0; i < todo.length; i++) {
    const s = todo[i],
      from = key(s),
      node = nodes.get(s.at)!;
    reached.add(s.at);
    if (!node.choices.length) {
      ending.push(from);
      continue;
    }
    let ways = 0;
    node.choices.forEach((c, j) => {
      if (c.require && !s.flags.includes(c.require)) return;
      ways++;
      taken.add(s.at + '-' + j);
      const target = walk(story, s, j),
        to = key(target);
      if (!visited.has(to)) {
        visited.add(to);
        source.set(to, { prior: i, choice: j, visible: ways });
        todo.push(target);
      }
      if (!parents.has(to)) parents.set(to, []);
      parents.get(to)!.push(from);
    });
    if (!ways) dead.add(s.at);
  }
  const safe = new Set(ending),
    back = [...ending];
  for (let i = 0; i < back.length; i++)
    for (const p of parents.get(back[i]) || []) {
      if (!safe.has(p)) {
        safe.add(p);
        back.push(p);
      }
    }
  function route(target: Session) {
    const steps: Step[] = [];
    let at = target;
    while (true) {
      const edge = source.get(key(at));
      if (!edge) {
        steps.push(at);
        break;
      }
      steps.push({ ...at, choice: edge.choice, visible: edge.visible });
      at = todo[edge.prior];
    }
    return steps.reverse();
  }
  const paths = new Map<string, Step[]>(),
    examples = new Map<string, Rehearsal>();
  for (const s of todo) {
    if (!paths.has(s.at)) paths.set(s.at, route(s));
    const choices = nodes.get(s.at)!.choices;
    const kind = !choices.length
      ? 'ending'
      : safe.has(key(s))
        ? null
        : choices.every((c) => c.require && !s.flags.includes(c.require))
          ? 'locked'
          : 'trapped';
    // An inventory can be trapped at a scene that is safe with other flags.
    if (kind && !examples.has(s.at + kind)) examples.set(s.at + kind, { kind, steps: route(s) });
  }
  return {
    paths,
    cases: [...examples.values()],
    states: todo.length,
    endings: [...new Set(ending.map((k) => k.split(':')[0]))],
    unreachable: story.nodes.filter((n) => !reached.has(n.id)).map((n) => n.id),
    blocked: story.nodes
      .filter((n) => reached.has(n.id) && n.choices.some((_, i) => !taken.has(n.id + '-' + i)))
      .map((n) => n.id),
    traps: [...new Set(todo.filter((s) => !safe.has(key(s))).map((s) => s.at))],
    dead: [...dead],
  };
}
export function layers(story: Story) {
  const known = new Map<string, number>([[story.start, 0]]),
    queue = [story.start];
  for (let i = 0; i < queue.length; i++) {
    const from = queue[i];
    for (const c of story.nodes.find((n) => n.id === from)!.choices)
      if (!known.has(c.to)) {
        known.set(c.to, known.get(from)! + 1);
        queue.push(c.to);
      }
  }
  const tail = Math.max(...known.values()) + 1,
    rows: Scene[][] = [];
  for (const n of story.nodes) {
    const i = known.get(n.id) ?? tail;
    (rows[i] ??= []).push(n);
  }
  return rows;
}
export function routeReport(story: Story, sk = false) {
  const result = checkStory(story);
  const t = (skText: string, enText: string) => (sk ? skText : enText);
  const title = (id: string) =>
    id + ' · ' + story.nodes.find((n) => n.id === id)!.title.replace(/\s+/g, ' ');
  const lines = [
    'INK TRAIL   /   ' + story.title.replace(/\s+/g, ' '),
    t('Scény', 'Scenes') +
      '   ' +
      story.nodes.length +
      '     ' +
      t('Stavy', 'States') +
      '   ' +
      result.states +
      '     ' +
      t('Konce', 'Endings') +
      '   ' +
      result.endings.length,
    t(
      'Čísla počítajú len dostupné voľby. Každú trasu začni odznova.',
      'Numbers count visible options only. Start each route from the beginning.'
    ),
    t(
      'V prehrávači Godot zadaj po -- prepínač --route s číslami.',
      'In the Godot player, put the --route flag after --.'
    ),
  ];
  for (const item of result.cases) {
    const steps = item.steps;
    const heading =
      item.kind === 'ending'
        ? t('KONIEC', 'ENDING')
        : item.kind === 'locked'
          ? t('ZAMKNUTÉ', 'LOCKED')
          : t('BEZ CESTY KU KONCU', 'NO PATH TO AN ENDING');
    lines.push(
      '',
      heading + '   /   ' + title(steps.at(-1)!.at),
      steps.length === 1
        ? t('Úvodná scéna', 'Opening scene')
        : '--route=' +
            steps
              .slice(1)
              .map((s) => s.visible)
              .join(',')
    );
    steps.forEach((s, i) => {
      const choice = i
        ? story.nodes.find((n) => n.id === steps[i - 1].at)!.choices[s.choice!]
        : null;
      lines.push(
        '  ' +
          (choice ? s.visible + '   ' + choice.label.replace(/\s+/g, ' ') + '   →   ' : '•   ') +
          title(s.at) +
          (s.flags.length ? '   [' + s.flags.join(', ') + ']' : '')
      );
    });
  }
  for (const [name, ids] of [
    [t('NEDOSTUPNÉ', 'UNREACHABLE'), result.unreachable],
    [t('NEPOUŽITEĽNÁ VOĽBA', 'UNUSABLE CHOICE'), result.blocked],
  ] as const) {
    if (ids.length) lines.push('', name, ...ids.map(title));
  }
  return lines.join('\n') + '\n';
}
export function standalone(
  source: Story,
  sk = false,
  translation: Story | null = null,
  language: 'sk' | 'en' = sk ? 'sk' : 'en'
) {
  const encode = (story: Story | null) =>
    JSON.stringify(story)
      .replaceAll('<', '\\u003c')
      .replaceAll('>', '\\u003e')
      .replaceAll('&', '\\u0026');
  const book = normalize(source);
  const partner = translation ? normalize(translation) : null;
  if (partner && !compatible(book, partner)) throw Error('structure');
  const languageLabel = language === 'sk' ? 'sk' : 'en';
  return `<!doctype html><html lang="${sk ? 'sk' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ink Trail</title>
<style>body{margin:0;background:#0b1c29}${readerLayout}</style></head>
<body><main id="reader"></main>
<script type="application/json" id="story">${encode(book)}</script>
<script type="application/json" id="edition">${encode(partner)}</script>
<script>
const data=JSON.parse(document.getElementById('story').textContent);document.title=data.title;
const partner=JSON.parse(document.getElementById('edition').textContent);
(${mountReader.toString()})(document.getElementById('reader'),data,${sk},[],partner,false,'${languageLabel}');
</script></body></html>`;
}
