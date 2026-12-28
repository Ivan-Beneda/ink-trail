import type { Story } from './story.ts';

export type Segment = {
  key: string;
  node: string;
  source: string;
  limit: number;
  kind: 'book' | 'heading' | 'passage' | 'choice';
  slot: number;
};
export type Texts = Map<string, string>;

export function segments(source: Story): Segment[] {
  const rows: Segment[] = [
    {
      key: 'story/title',
      kind: 'book',
      node: source.start,
      source: source.title,
      limit: 80,
      slot: -1,
    },
  ];
  for (const node of source.nodes) {
    const id = node.id;
    rows.push({
      key: id + '/title',
      kind: 'heading',
      node: id,
      source: node.title,
      limit: 64,
      slot: -1,
    });
    // Empty msgid is the PO metadata entry. Empty passages stay empty.
    if (node.text.trim())
      rows.push({
        key: id + '/body',
        kind: 'passage',
        node: id,
        source: node.text,
        limit: 1800,
        slot: -1,
      });
    node.choices.forEach((c, i) => {
      const key = [id, 'choice', i + 1, c.to, c.require || '-', c.give || '-'].join('/');
      rows.push({ key, kind: 'choice', node: id, source: c.label, limit: 96, slot: i });
    });
  }
  return rows;
}

// Translations may reorder the scene array. Choices must keep the original
// order because a replay uses visible choice numbers after flag filtering.
export function compatible(a: Story, b: Story) {
  if (a.start !== b.start || a.nodes.length !== b.nodes.length) return false;
  const scenes = new Map(b.nodes.map((n) => [n.id, n]));
  return a.nodes.every((n) => {
    const alt = scenes.get(n.id);
    return (
      alt !== undefined &&
      n.choices.length === alt.choices.length &&
      !!n.text.trim() === !!alt.text.trim() &&
      n.choices.every((c, i) => {
        const t = alt.choices[i];
        return c.to === t.to && c.give === t.give && c.require === t.require;
      })
    );
  });
}
export function within(row: Segment, value: string) {
  return (
    value.length <= row.limit &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff]/u.test(value)
  );
}
export function valid(row: Segment, value: string) {
  return !!value.trim() && within(row, value);
}
export function paired(a: Story, b: Story): Texts {
  if (!compatible(a, b)) throw Error('structure');
  const target = new Map(segments(b).map((r) => [r.key, r.source]));
  for (const row of segments(a)) if (!valid(row, target.get(row.key) ?? '')) throw Error('text');
  return target;
}

// Changing a sentence or a choice edge invalidates exactly those contexts.
export function keep(old: Story, next: Story, values: Texts): Texts {
  const result: Texts = new Map(),
    previous = new Map(segments(old).map((s) => [s.key, s.source]));
  for (const row of segments(next)) {
    const value = values.get(row.key);
    if (value !== undefined && previous.get(row.key) === row.source) result.set(row.key, value);
  }
  return result;
}
export function translate(story: Story, values: Texts, fallback = false): Story {
  const copy = structuredClone(story);
  const nodes = new Map(copy.nodes.map((n) => [n.id, n]));
  for (const row of segments(story)) {
    const value = values.get(row.key) ?? '';
    if (!valid(row, value)) {
      if (!fallback) throw Error('unfinished');
      continue;
    }
    const scene = nodes.get(row.node)!;
    switch (row.kind) {
      case 'book':
        copy.title = value;
        break;
      case 'heading':
        scene.title = value;
        break;
      case 'passage':
        scene.text = value;
        break;
      case 'choice':
        scene.choices[row.slot].label = value;
        break;
    }
  }
  return copy;
}
