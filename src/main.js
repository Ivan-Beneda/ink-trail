import { $, $$, sk, t, store, read, download, toast, ready } from './ui.js';
import { normalize, walk, begin, layers, checkStory, standalone } from './story.ts';
import enStory from '../Godot/story-en.json';
import skStory from '../Godot/story-sk.json';
import './style.css';

const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const key = 'ink.1.' + (sk ? 'sk' : 'en');
const sample = () => normalize(sk ? skStory : enStory);
let story,
  selected,
  mode = 'write',
  trail = [],
  stats,
  zoom = 1;
const history = [],
  future = [];
try {
  story = normalize(read(key, null));
} catch {
  story = sample();
}
selected = story.start;
const scene = (id) => story.nodes.find((n) => n.id === id);
const tell = (message) => toast(message);
$('#app').innerHTML = `
<header class="row"><svg width="35" viewBox="0 0 42 46" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 38Q7 6 36 4Q38 35 6 38L30 11M5 38L1 44M17 25L17 14M19 24L28 23"/></svg>
<h1>Ink Trail</h1><input id="title" maxlength="80" aria-label="${t('Názov príbehu', 'Story title')}">
<button id="play" class="primary"></button>
</header>
<section id="studio">
<div class="commands row"><button id="add">+ ${t('Scéna', 'Scene')}</button>
<button id="undo" aria-label="${t('Späť', 'Undo')}">↶</button><button id="redo" aria-label="${t('Zopakovať', 'Redo')}">↷</button>
<span id="status" role="status"></span>
<button id="new" class="push">${t('Nový', 'New')}</button>
<button id="sample">${t('Ukážka', 'Example')}</button></div>
<div class="panes"><div class="map"><div id="viewport"><div id="tree"></div></div>
<div class="zoom row"><button id="smaller" aria-label="${t('Zmenšiť', 'Zoom out')}">−</button><button id="fit">${t('Celok', 'Fit')}</button><button id="larger" aria-label="${t('Zväčšiť', 'Zoom in')}">+</button></div></div>
<aside id="edit"></aside></div>
<div id="audit"></div>
</section>
<section id="reader" hidden>
<svg class="tower" viewBox="0 0 420 450" aria-hidden="true"><circle cx="130" cy="94" r="52" fill="#ffdb9e"/>
<path d="M0 299H420V450H0" fill="#455e6c"/><path d="M0 306h180m-156 10h130m-95 11h111m-100 10h30" fill="none" stroke="#fddc98" stroke-width="3"/>
<path d="M231 120h43l24 191h-93Z" fill="#ffecd0"/><path d="M224 173h57l7 62h-72Z" fill="#cd5948"/>
<path d="M218 126h68m-58-45h48v37h-48Z" fill="#ffbf5b" stroke="#253a48" stroke-width="7"/>
<path d="M210 78l42-35 42 35ZM0 450l113-91 51-24 64-42 68 2 124-75v230Z" fill="#1e3341"/>
<path d="M230 102L0 9V144Z" fill="#ffde9e" opacity=".21"/></svg>
<article id="page"></article></section>
<footer class="row"><span id="saved"></span><input type="file" id="file" hidden accept=".json,application/json">
<button id="open">${t('Otvoriť', 'Load')} JSON</button><button id="json">JSON ↓</button><button id="html">${t('Príbeh', 'Story')} HTML ↓</button>
</footer>`;
function save() {
  const ok = store(key, story);
  $('#saved').textContent = ok
    ? t('Uložené v tomto prehliadači', 'Saved in this browser')
    : t('Ulož si zálohu JSON', 'Save a JSON backup');
}
function graph() {
  const rows = layers(story),
    section = $('#tree');
  const width = Math.max(500, Math.max(...rows.map((r) => r.length)) * 158 + 30),
    height = rows.length * 122 + 30;
  const positions = {};
  rows.forEach((row, i) =>
    row.forEach((n, j) => {
      positions[n.id] = [width / 2 + (j - (row.length - 1) / 2) * 158, 74 + i * 122];
    })
  );
  let curves = '',
    nodes = '';
  const warning = new Set([...stats.traps, ...stats.unreachable, ...stats.blocked]);
  for (const n of story.nodes) {
    const [x, y] = positions[n.id];
    for (const [i, c] of n.choices.entries()) {
      const [u, v] = positions[c.to],
        dx = x + (i - (n.choices.length - 1) * 0.5) * 22;
      const source = y + 33,
        dest = v - 34;
      const side = Math.sign(u - x);
      const path =
        v === y && Math.abs(u - x) === 158
          ? 'M' + (x + 68 * side) + ' ' + y + ' L' + (u - 68 * side) + ' ' + v
          : v > y
            ? 'M' +
              dx +
              ' ' +
              source +
              ' C ' +
              dx +
              ' ' +
              (source + 36) +
              ' ' +
              u +
              ' ' +
              (dest - 36) +
              ' ' +
              u +
              ' ' +
              dest
            : 'M' +
              (x + 68) +
              ' ' +
              y +
              ' C ' +
              (width + 10) +
              ' ' +
              (y + 58) +
              ' ' +
              (width + 10) +
              ' ' +
              (v - 55) +
              ' ' +
              (u + 68) +
              ' ' +
              v;
      curves +=
        '<path d="' +
        path +
        '" stroke="' +
        (selected === n.id ? '#bc573e' : '#928475') +
        '" ' +
        (c.require ? 'stroke-dasharray="4 4"' : '') +
        ' marker-end="url(#end)"/>';
    }
    const at =
      n.id === story.start
        ? t('ZAČIATOK', 'START')
        : !n.choices.length
          ? t('KONIEC', 'END')
          : n.id.toUpperCase();
    nodes +=
      '<button data-id="' +
      n.id +
      '" class="node ' +
      (n.choices.length ? '' : 'leaf') +
      (warning.has(n.id) ? ' warned' : '') +
      '" aria-pressed="' +
      (selected === n.id) +
      '" style="left:' +
      (x - 68) +
      'px;top:' +
      (y - 33) +
      'px"><small>' +
      at +
      (n.choices.length ? '  /  ' + n.choices.length : '  ◆') +
      '</small><b>' +
      escape(n.title) +
      '</b></button>';
  }
  const factor =
    Math.min(1, Math.max(0.5, $('#viewport').clientWidth / Math.min(width, 510))) * zoom;
  section.style.width = width * factor + 'px';
  section.style.height = height * factor + 'px';
  section.innerHTML =
    '<div class="scheme" style="width:' +
    width +
    'px;height:' +
    height +
    'px;transform:scale(' +
    factor +
    ')"><svg width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '" fill="none" stroke-width="2"><defs><marker id="end" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path fill="#876e59" d="M0 0L10 5 0 10Z"/></marker></defs>' +
    curves +
    '</svg>' +
    nodes +
    '</div>';
  for (const btn of $$('.node'))
    btn.onclick = () => {
      selected = btn.dataset.id;
      refresh();
    };
}
function options(to) {
  return story.nodes
    .map(
      (n) =>
        '<option value="' +
        n.id +
        '" ' +
        (n.id === to ? 'selected' : '') +
        '>' +
        n.id.slice(1) +
        ' · ' +
        escape(n.title) +
        '</option>'
    )
    .join('');
}
function edit() {
  const n = scene(selected);
  $('#edit').innerHTML = `
 <div class="row"><b>${t('Scéna', 'Scene')} ${n.id.slice(1)}</b><button id="start" class="push" ${n.id === story.start ? 'disabled' : ''}>${t('Začiatok', 'Set start')}</button>
 <button id="remove" ${story.nodes.length === 1 ? 'disabled' : ''}>${t('Odobrať', 'Remove')}</button></div>
 <label>${t('Názov scény', 'Scene title')}<input id="section" value="${escape(n.title)}" maxlength="64"></label>
 <label>${t('Text', 'Passage')}<textarea id="text" rows="3" maxlength="1800">${escape(n.text)}</textarea></label>
 <div class="row"><b>${t('Rozhodnutia', 'Choices')} · ${n.choices.length}</b><button class="push" id="choice" ${n.choices.length >= 6 ? 'disabled' : ''}>+ ${t('Voľba', 'Choice')}</button></div>
 <div id="choices">${
   n.choices
     .map(
       (
         c,
         i
       ) => `<div class="edge"><div class="row"><input aria-label="${t('Voľba', 'Choice')} ${i + 1}" maxlength="96" data-label="${i}" value="${escape(c.label)}">
 <button data-cut="${i}" aria-label="${t('Odobrať voľbu', 'Remove choice')} ${i + 1}">×</button></div>
 <div class="row"><span>↳</span><select data-target="${i}" aria-label="${t('Smer', 'Target')} ${i + 1}">${options(c.to)}</select>
 <button class="logic" data-flags="${i}" aria-expanded="${!!(c.give || c.require)}">${t('Podmienky', 'Flags')}</button></div>
 <div class="flags" ${c.give || c.require ? '' : 'hidden'}><label>${t('Vyžaduje', 'Requires')}<input maxlength="20" data-require="${i}" value="${escape(c.require)}"></label><label>${t('Pridá', 'Grants')}<input maxlength="20" data-give="${i}" value="${escape(c.give)}"></label></div></div>`
     )
     .join('') ||
   '<p>' +
     t('Bez ďalšej voľby sa tu príbeh končí.', 'A scene without choices ends the story.') +
     '</p>'
 }</div>`;
  $('#start').onclick = () => modify((s) => (s.start = selected));
  $('#remove').onclick = () => {
    const next = story.nodes.find((n) => n.id !== selected).id;
    modify((s) => {
      s.nodes = s.nodes.filter((n) => n.id !== selected);
      for (const node of s.nodes) node.choices = node.choices.filter((c) => c.to !== selected);
      if (s.start === selected) s.start = next;
    }, next);
  };
  $('#choice').onclick = () =>
    modify((s, x) =>
      x.choices.push({
        label: t('Ďalej', 'Continue'),
        to: s.nodes.find((a) => a.id !== selected)?.id || selected,
        require: '',
        give: '',
      })
    );
  for (const el of $$('[data-cut]'))
    el.onclick = () => modify((s, x) => x.choices.splice(+el.dataset.cut, 1));
  for (const el of $$('[data-flags]'))
    el.onclick = () => {
      const flags = el.closest('.edge').querySelector('.flags');
      flags.hidden = !flags.hidden;
      el.setAttribute('aria-expanded', String(!flags.hidden));
    };
  for (const v of ['label', 'target', 'require', 'give'])
    for (const el of $$('[data-' + v + ']'))
      el.onchange = () => {
        const value = el.value;
        modify(
          (s, x) => (x.choices[+el.dataset[v]][v === 'target' ? 'to' : v] = value),
          selected,
          false
        );
      };
  $('#section').onchange = (e) => modify((s, x) => (x.title = e.target.value), selected, false);
  $('#text').onchange = (e) => modify((s, x) => (x.text = e.target.value), selected, false);
}
function report() {
  $('#status').textContent =
    t('Scény', 'Scenes') +
    ' ' +
    story.nodes.length +
    '   ·   ' +
    t('Konce', 'Endings') +
    ' ' +
    stats.endings.length;
  const problems = [
    [stats.unreachable, t('Nedostupné scény', 'Unreachable scenes')],
    [stats.traps, t('Bez cesty ku koncu', 'No path to an ending')],
    [stats.blocked, t('Nedostupná voľba', 'Unusable choice')],
  ];
  $('#audit').replaceChildren();
  for (const [list, message] of problems) {
    if (!list.length) continue;
    const p = document.createElement('p');
    p.textContent = message + '  ';
    for (const id of list) {
      const b = document.createElement('button');
      b.textContent = scene(id).title;
      b.onclick = () => {
        selected = id;
        refresh();
        focusNode();
      };
      p.append(b);
    }
    $('#audit').append(p);
  }
  if (!$('#audit').children.length)
    $('#audit').textContent = t(
      '✓ Zo všetkých dostupných stavov sa dá dostať na koniec.',
      '✓ Every reachable state has a path to an ending.'
    );
}
function refresh(full = true) {
  $('#title').value = story.title;
  $('#undo').disabled = !history.length;
  $('#redo').disabled = !future.length;
  stats = checkStory(story);
  report();
  graph();
  if (full) edit();
  else
    for (const el of $$('[data-target]'))
      el.innerHTML = options(scene(selected).choices[+el.dataset.target].to);
}
function apply(next, id, full = true) {
  const validated = normalize(next);
  history.push({ story, selected });
  if (history.length > 60) history.shift();
  future.length = 0;
  story = validated;
  selected = id;
  save();
  refresh(full);
}
function modify(action, id = selected, full = true) {
  const next = structuredClone(story);
  try {
    action(
      next,
      next.nodes.find((n) => n.id === selected)
    );
    apply(next, id, full);
  } catch (e) {
    refresh();
    tell(
      e.message === 'flag' || e.message === 'flags'
        ? t('Použi najviac 8 príznakov, napr. kluc_1.', 'Use up to eight flags such as key_1.')
        : t('Skontroluj názov alebo dĺžku textu.', 'Check the title or text length.')
    );
  }
}
$('#title').onchange = (e) => modify((s) => (s.title = e.target.value), selected, false);
function focusNode() {
  const area = $('#viewport'),
    btn = $('[data-id="' + selected + '"]');
  const a = area.getBoundingClientRect(),
    b = btn.getBoundingClientRect();
  area.scrollBy({
    top: b.y - a.y - (a.height - b.height) / 2,
    left: b.x - a.x - (a.width - b.width) / 2,
  });
}
function restore(source, dest) {
  if (!source.length) return;
  dest.push({ story, selected });
  const back = source.pop();
  story = back.story;
  selected = back.selected;
  save();
  refresh();
  focusNode();
}
$('#undo').onclick = () => restore(history, future);
$('#redo').onclick = () => restore(future, history);
$('#add').onclick = () => {
  if (story.nodes.length >= 64) {
    tell(t('Limit je 64 scén.', 'Maximum 64 scenes.'));
    return;
  }
  let i = 1;
  while (scene('s' + i)) i++;
  const id = 's' + i;
  modify((s, n) => {
    s.nodes.push({ id, title: t('Nová scéna ', 'Scene ') + i, text: '', choices: [] });
    if (n.choices.length < 6)
      n.choices.push({ label: t('Pokračovať', 'Continue'), to: id, require: '', give: '' });
  }, id);
  focusNode();
  $('#section').select();
};
$('#new').onclick = () =>
  apply(
    {
      title: t('Nový príbeh', 'Untitled story'),
      start: 's1',
      nodes: [{ id: 's1', title: t('Úvod', 'Opening'), text: '', choices: [] }],
    },
    's1'
  );
$('#sample').onclick = () => apply(sample(), 's1');
$('#smaller').onclick = () => {
  zoom = Math.max(0.4, zoom * 0.8);
  graph();
};
$('#larger').onclick = () => {
  zoom = Math.min(2, zoom * 1.25);
  graph();
};
$('#fit').onclick = () => {
  zoom = 1;
  graph();
  focusNode();
};
new ResizeObserver(() => {
  if (mode === 'write') graph();
}).observe($('#viewport'));
function play() {
  const state = trail.at(-1),
    node = scene(state.at);
  $('#page').innerHTML =
    '<small>' +
    escape(story.title) +
    '</small><h2>' +
    escape(node.title) +
    '</h2><p>' +
    escape(node.text) +
    '</p>';
  const choices = node.choices
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !c.require || state.flags.includes(c.require));
  for (const { c, i } of choices) {
    const btn = document.createElement('button');
    btn.className = 'pick';
    btn.textContent = '→   ' + c.label;
    btn.onclick = () => {
      trail.push(walk(story, state, i));
      play();
    };
    $('#page').append(btn);
  }
  if (!choices.length) {
    const end = document.createElement('strong');
    end.textContent = node.choices.length
      ? t('Chýba splnená podmienka', 'No unlocked choice')
      : t('Koniec', 'The end');
    $('#page').append(end);
  }
  const bar = document.createElement('div');
  bar.className = 'row';
  bar.innerHTML =
    '<button id="back" ' +
    (trail.length === 1 ? 'disabled' : '') +
    '>' +
    t('Späť', 'Back') +
    '</button><button id="again">' +
    t('Od začiatku', 'Restart') +
    '</button>';
  $('#page').append(bar);
  $('#back').onclick = () => {
    if (trail.length > 1) trail.pop();
    play();
  };
  $('#again').onclick = () => {
    trail = [begin(story)];
    play();
  };
}
function display() {
  const reading = mode === 'read';
  $('#studio').hidden = reading;
  $('#reader').hidden = !reading;
  $('#title').disabled = reading;
  $('#play').textContent = reading ? t('← Upraviť', '← Edit') : t('▶ Čítať', '▶ Read');
  $('#open').disabled = reading;
  if (reading) {
    trail = [begin(story)];
    play();
  } else refresh();
}
$('#play').onclick = () => {
  mode = mode === 'write' ? 'read' : 'write';
  display();
};
$('#json').onclick = () =>
  download('story.json', JSON.stringify(story, null, 2), 'application/json');
$('#html').onclick = () => download('story.html', standalone(story, sk), 'text/html;charset=utf-8');
$('#open').onclick = () => $('#file').click();
$('#file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 1048576) throw Error();
    const next = normalize(JSON.parse(await file.text()));
    apply(next, next.start);
    focusNode();
  } catch {
    tell(t('Neplatný súbor Ink Trail', 'Invalid Ink Trail file'));
  }
};
display();
save();
ready();
