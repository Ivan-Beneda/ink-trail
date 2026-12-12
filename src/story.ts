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
export function checkStory(story: Story) {
  // A scene may have a route out with one inventory and be trapped with another.
  const key = (s: Session) => s.at + ':' + s.flags.join(',');
  const todo = [begin(story)],
    visited = new Set<string>([key(todo[0])]);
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
  return {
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
export function standalone(source: Story, sk = false) {
  const data = JSON.stringify(normalize(source))
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026');
  const again = sk ? 'Čítať odznova' : 'Read again',
    back = sk ? 'Späť' : 'Back';
  return `<!doctype html><html lang="${sk ? 'sk' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ink Trail</title>
 <style>*{box-sizing:border-box}body{margin:0;color:#332d24;background:#f8f2e4;font:20px/1.6 Georgia,serif}main{max-width:660px;margin:9vh auto;padding:24px;overflow-wrap:anywhere}h1{font-weight:400;font-size:clamp(35px,6vw,52px);line-height:1.05}small{font:600 14px system-ui;color:#8e422d}p{white-space:pre-wrap}button{cursor:pointer;background:none;border:0;border-bottom:1px solid #bdab97;padding:12px 0;text-align:left;width:100%;font:inherit;color:#813c27;overflow-wrap:anywhere}button:hover{background:#e8dfcc}footer{margin-top:42px;display:flex;gap:14px}footer button{font:600 14px system-ui;width:auto}button:disabled{opacity:.5}</style></head>
 <body><main><small></small><h1></h1><p></p><section></section><footer><button id="back">${back}</button><button id="again">${again}</button></footer></main>
 <script type="application/json" id="story">${data}</script>
 <script>
 const q=s=>document.querySelector(s),data=JSON.parse(q('#story').textContent);document.title=data.title;let states=[]
 function reset(){states=[{id:data.start,flags:[]}];render()}
 function render(){const state=states.at(-1),node=data.nodes.find(n=>n.id===state.id)
 q('small').textContent=data.title;q('h1').textContent=node.title;q('p').textContent=node.text
 q('section').replaceChildren();q('#back').disabled=states.length===1
 for(const c of node.choices){if(c.require&&!state.flags.includes(c.require))continue
 const b=document.createElement('button');b.textContent='→ '+c.label
 b.onclick=()=>{states.push({id:c.to,flags:c.give?[...new Set([...state.flags,c.give])]:state.flags});render()};q('section').append(b)}
 }
 q('#again').onclick=reset;q('#back').onclick=()=>{if(states.length>1)states.pop();render()};reset()
 </script></body></html>`;
}
