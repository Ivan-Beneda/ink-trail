import { $, $$, sk, t, store, read, download, toast, ready } from './ui.js';
import { normalize, layers, checkStory, standalone, routeReport } from './story.ts';
import enStory from '../Godot/story-en.json';
import skStory from '../Godot/story-sk.json';
import { mountReader, readerLayout } from './reader.ts';
import enSignal from '../Godot/story-signal-en.json';
import skSignal from '../Godot/story-signal-sk.json';
import { translator, deskLayout } from './translator.js';
import './style.css';
import './edition.css';

const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const key = 'ink.1.' + (sk ? 'sk' : 'en');
const books = [
  { en: normalize(enStory), sk: normalize(skStory) },
  { en: normalize(enSignal), sk: normalize(skSignal) },
];
const sample = (index = 0) => books[index][sk ? 'sk' : 'en'];
let story,
  selected,
  mode = 'write',
  stopReader,
  rehearsal = -1,
  stats,
  zoom = 1;
const history = [],
  future = [];
const params = new URLSearchParams(location.search);
const guestBook = params.get('book');
let guest = guestBook === 'signal' || guestBook === 'ferry';
function draft() {
  try {
    return normalize(read(key, null));
  } catch {
    return sample();
  }
}
// Shared story links never read or replace a local draft. Opening the
// editor from one of these links returns to the reader's own source.
story = guest ? sample(guestBook === 'signal' ? 1 : 0) : draft();
selected = story.start;
const scene = (id) => story.nodes.find((n) => n.id === id);
const tell = (message) => toast(message);
$('#app').innerHTML = `<style>${readerLayout}</style>
<header class="row"><svg width="35" viewBox="0 0 42 46" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 38Q7 6 36 4Q38 35 6 38L30 11M5 38L1 44M17 25L17 14M19 24L28 23"/><path d="M14 39H39"/><circle cx="32" cy="33" r="2" fill="currentColor"/></svg>
<h1>Ink Trail</h1><input id="title" maxlength="80" aria-label="${t('Názov príbehu', 'Story title')}">
<button id="translate" aria-pressed="false"></button>
<button id="play" class="primary"></button>
</header>
<section id="studio">
<div class="commands row"><button id="add">+ ${t('Scéna', 'Scene')}</button>
<button id="undo" aria-label="${t('Späť', 'Undo')}" title="Ctrl + Z">↶</button><button id="redo" aria-label="${t('Zopakovať', 'Redo')}" title="Ctrl + Shift + Z">↷</button>
<span id="status" role="status"></span>
<button id="new" class="push">${t('Nový', 'New')}</button>
<button id="sample">${t('Posledný prívoz', 'The Last Ferry')}</button>
<button id="signal">${t('Jedenásť minút', 'Eleven Minutes')}</button></div>
<div class="panes"><div class="workspace"><div class="map">
<div class="map-bar row">
<div><b>${t('Mapa príbehu', 'Story map')}</b><span>${t('Vyber scénu a uprav jej text.', 'Select a scene to edit its passage.')}</span></div>
<div class="zoom row"><button id="smaller" aria-label="${t('Zmenšiť', 'Zoom out')}">−</button><button id="fit">${t('Celok', 'Fit')}</button><button id="larger" aria-label="${t('Zväčšiť', 'Zoom in')}">+</button></div>
</div>
<div id="viewport" role="region" aria-label="${t('Vetvenie príbehu', 'Branching story')}"><div id="tree"></div></div>
<div class="legend row"><span>${t('Voľba', 'Choice')}</span><span>${t('Podmienka', 'Requires a flag')}</span><span>${t('Návrat', 'Loop back')}</span></div>
</div>
<section class="tests">
<div class="row"><label for="route">${t('Skúšobná trasa', 'Test route')}</label>
<button id="report" class="push">${t('Prehľad TXT', 'Test log TXT')} ↓</button></div>
<div class="row test-row"><select id="route"></select><button id="run-route">${t('Prehrať', 'Rehearse')} →</button></div>
<p id="route-note"></p><div id="audit" role="status"></div>
</section>
</div>
<aside id="edit"></aside></div>
<datalist id="flaglist"></datalist>
</section>
${deskLayout}
<section id="reader" hidden></section>
<footer class="row"><span id="saved"></span><input type="file" id="file" hidden accept=".json,application/json">
<button id="open">${t('Otvoriť', 'Load')} JSON</button><button id="json">${t('Zdroj', 'Source')} JSON ↓</button><button id="html">${t('Príbeh', 'Story')} HTML ↓</button>
</footer>`;
const desk = translator(books, (id, partner, language) => {
  selected = id;
  readFrom(stats.paths.get(id), { story: partner, language }, true);
});
function save() {
  const ok = store(key, story);
  $('#saved').textContent = ok
    ? t('Uložené v tomto prehliadači', 'Saved in this browser')
    : t('Ulož si zálohu JSON', 'Save a JSON backup');
}
function graph() {
  const rows = layers(story),
    section = $('#tree'),
    area = $('#viewport');
  const restore = section.contains(document.activeElement)
    ? document.activeElement.dataset.id
    : null;
  const compact = area.clientWidth < 540;
  const span = compact ? 119 : 191,
    nodeWidth = compact ? 108 : 164,
    nodeHeight = compact ? 70 : 68;
  const width = Math.max(3, ...rows.map((r) => r.length)) * span + (compact ? 10 : 28);
  const height = rows.length * 107 + 5;
  const route = stats.cases[rehearsal]?.steps || [];
  const positions = {};
  rows.forEach((row, i) =>
    row.forEach((n, j) => {
      positions[n.id] = [width / 2 + (j - (row.length - 1) / 2) * span, 55 + i * 107];
    })
  );
  let curves = '',
    nodes = '';
  const warning = new Set([...stats.traps, ...stats.unreachable, ...stats.blocked]);
  for (const n of story.nodes) {
    const [x, y] = positions[n.id],
      half = nodeWidth / 2,
      bottom = y + nodeHeight / 2;
    for (const [i, c] of n.choices.entries()) {
      const [u, v] = positions[c.to],
        dx = x + (i - (n.choices.length - 1) * 0.5) * Math.min(24, (nodeWidth - 30) / 6);
      const side = Math.sign(u - x),
        dest = v - nodeHeight / 2 - 3;
      const link = route.some((s, j) => j > 0 && route[j - 1].at === n.id && s.choice === i);
      const feedback = y >= v;
      const near = v === y && Math.abs(u - x) === span;
      const sideX = Math.min(width - 4, Math.max(x, u) + half + Math.max(12, span * 0.21));
      const path = near
        ? `M${x + half * side} ${y}H${u - (half + 2) * side}`
        : !feedback
          ? `M${dx} ${bottom} C${dx} ${bottom + 20} ${u} ${dest - 20} ${u} ${dest}`
          : u === x && v === y
            ? `M${x + half} ${y + 9} C${sideX} ${y + 43} ${sideX} ${y - 43} ${x + half + 2} ${y - 9}`
            : `M${x + half} ${y} C${sideX} ${y} ${width - 7} ${y - 4} ${width - 7} ${(y + v) / 2} S${sideX} ${v} ${u + half + 2} ${v}`;
      const color = link
        ? 'route'
        : selected === n.id && rehearsal < 0
          ? 'active'
          : feedback && !near
            ? 'loop'
            : 'normal';
      curves += `<path d="${path}" class="line ${color}" ${c.require ? 'stroke-dasharray="4 4"' : ''} marker-end="url(#end-${color})"><title>${escape(c.label)}${c.require ? ' · ' + c.require : ''}</title></path>`;
    }
    const at =
      n.id === story.start
        ? t('Úvod', 'Start')
        : !n.choices.length
          ? t('Koniec', 'End')
          : t('Scéna', 'Scene');
    const onPath = route.some((s) => s.at === n.id);
    nodes += `<button data-id="${n.id}" title="${escape(n.title)}" class="node ${n.choices.length ? '' : 'leaf'} ${warning.has(n.id) ? 'warned' : ''} ${onPath ? 'on-path' : ''}" aria-pressed="${selected === n.id}" style="width:${nodeWidth}px;height:${nodeHeight}px;left:${x - half}px;top:${y - nodeHeight / 2}px"><small>${at} ${n.id.slice(1).padStart(2, '0')} ${warning.has(n.id) ? '!' : !n.choices.length ? '◆' : ''}</small><b>${escape(n.title)}</b></button>`;
  }
  const maxFit = Math.min(1, area.clientWidth / width, area.clientHeight / height);
  const factor = zoom === 0 ? maxFit : Math.max(compact ? 0.8 : 0.62, maxFit) * zoom;
  section.style.width = width * factor + 'px';
  section.style.height = height * factor + 'px';
  const ends = ['normal', 'loop', 'active', 'route']
    .map(
      (color) =>
        `<marker id="end-${color}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path class="head ${color}" d="M0 0L10 5 0 10Z"/></marker>`
    )
    .join('');
  section.innerHTML = `<div class="scheme" style="width:${width}px;height:${height}px;transform:scale(${factor})"><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none"><defs>${ends}</defs>${curves}</svg>${nodes}</div>`;
  for (const btn of $$('.node')) {
    btn.onclick = () => {
      selected = btn.dataset.id;
      refresh();
      const next = $('[data-id="' + selected + '"]');
      next.focus({ preventScroll: true });
      if (matchMedia('(max-width:740px)').matches) $('#edit').scrollIntoView({ block: 'start' });
    };
    btn.onkeydown = (e) => {
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const [x, y] = positions[btn.dataset.id];
      const vertical = ['ArrowUp', 'ArrowDown'].includes(e.key),
        sign = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1;
      const choices = Object.entries(positions).filter(([, [u, v]]) =>
        vertical ? (v - y) * sign > 0 : v === y && (u - x) * sign > 0
      );
      const distance = ([, [u, v]]) => Math.abs(v - y) * 100 + Math.abs(u - x);
      const target = choices.sort((a, b) => distance(a) - distance(b))[0]?.[0];
      if (target) {
        e.preventDefault();
        $('[data-id="' + target + '"]').focus();
      }
    };
  }
  if (restore) $('[data-id="' + restore + '"]')?.focus({ preventScroll: true });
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
 <div class="row edit-title"><b>${t('Scéna', 'Scene')} ${n.id.slice(1).padStart(2, '0')}</b><button id="start" class="push" ${n.id === story.start ? 'disabled' : ''}>${t('Začiatok', 'Set start')}</button>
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
       ) => `<div class="edge"><div class="row"><span class="index">${i + 1}</span><input aria-label="${t('Voľba', 'Choice')} ${i + 1}" maxlength="96" data-label="${i}" value="${escape(c.label)}">
 <button data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="${t('Posunúť vyššie', 'Move up')} ${i + 1}">↑</button><button data-cut="${i}" aria-label="${t('Odobrať voľbu', 'Remove choice')} ${i + 1}">×</button></div>
 <div class="row"><span class="index">↳</span><select data-target="${i}" aria-label="${t('Smer', 'Target')} ${i + 1}">${options(c.to)}</select>
 <button class="logic" data-flags="${i}" aria-expanded="${!!(c.give || c.require)}">${t('Podmienky', 'Flags')}</button></div>
 <div class="flags" ${c.give || c.require ? '' : 'hidden'}><label>${t('Vyžaduje', 'Requires')}<input list="flaglist" maxlength="20" autocomplete="off" data-require="${i}" value="${escape(c.require)}"></label><label>${t('Pridá', 'Grants')}<input list="flaglist" maxlength="20" autocomplete="off" data-give="${i}" value="${escape(c.give)}"></label></div></div>`
     )
     .join('') ||
   '<p>' +
     t('Bez ďalšej voľby sa tu príbeh končí.', 'A scene without choices ends the story.') +
     '</p>'
 }</div>
 <button id="test-scene" ${stats.paths.has(n.id) ? '' : 'disabled'}>${t('Čítať od tejto scény', 'Read from this scene')} →</button>`;
  $('#test-scene').onclick = () => {
    const route = stats.cases[rehearsal]?.steps || [];
    const through = route.findLastIndex((s) => s.at === n.id);
    readFrom(through >= 0 ? route.slice(0, through + 1) : stats.paths.get(n.id));
  };
  for (const el of $$('[data-up]'))
    el.onclick = () => {
      const i = +el.dataset.up;
      if (i > 0)
        modify((s, x) => {
          [x.choices[i - 1], x.choices[i]] = [x.choices[i], x.choices[i - 1]];
        });
    };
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
function routePanel() {
  const test = stats.cases[rehearsal];
  $('#route').replaceChildren(
    new Option(t('Vyber koniec alebo problém', 'Select an ending or issue'), '-1')
  );
  for (const [index, c] of stats.cases.entries()) {
    const name =
      c.kind === 'ending'
        ? t('Koniec', 'Ending')
        : c.kind === 'locked'
          ? t('Zamknuté', 'Locked')
          : t('Bez cesty ku koncu', 'No path to an ending');
    $('#route').add(new Option(name + '  ·  ' + scene(c.steps.at(-1).at).title, String(index)));
  }
  $('#route').value = String(rehearsal);
  $('#run-route').disabled = !test;
  $('#route-note').textContent = test
    ? (test.steps.length > 1
        ? t('Voľby', 'Choices') +
          '   ' +
          test.steps
            .slice(1)
            .map((s) => s.visible)
            .join(' → ')
        : t('Úvodná scéna', 'Opening scene')) +
      (test.steps.at(-1).flags.length ? '    /    ' + test.steps.at(-1).flags.join(', ') : '')
    : '';
  const flags = new Set(
    story.nodes.flatMap((n) => n.choices.flatMap((c) => [c.require, c.give])).filter(Boolean)
  );
  $('#flaglist').replaceChildren(...[...flags].map((name) => new Option(name, name)));
}
$('#route').onchange = () => {
  rehearsal = +$('#route').value;
  const choice = stats.cases[rehearsal];
  if (choice) selected = choice.steps.at(-1).at;
  refresh();
  focusNode();
};
$('#run-route').onclick = () => readFrom(stats.cases[rehearsal]?.steps);
$('#report').onclick = () =>
  download('story-routes.txt', routeReport(story, sk), 'text/plain;charset=utf-8');
function report() {
  routePanel();
  $('#status').textContent =
    t('Scény', 'Scenes') +
    ' ' +
    story.nodes.length +
    '   ·   ' +
    t('Konce', 'Endings') +
    ' ' +
    stats.endings.length +
    '   ·   ' +
    t('Stavy', 'States') +
    ' ' +
    stats.states;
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
  if (full) {
    edit();
    $('#edit').scrollTop = 0;
  } else
    for (const el of $$('[data-target]'))
      el.innerHTML = options(scene(selected).choices[+el.dataset.target].to);
}
function apply(next, id, full = true, inherit = false) {
  const validated = normalize(next);
  if (inherit) desk.inherit(story, validated);
  history.push({ story, selected });
  if (history.length > 60) history.shift();
  future.length = 0;
  rehearsal = -1;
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
    apply(next, id, full, true);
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
  rehearsal = -1;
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
$('#signal').onclick = () => {
  apply(sample(1), 's21');
  focusNode();
};
$('#smaller').onclick = () => {
  zoom = Math.max(0.4, (zoom || 1) * 0.8);
  graph();
};
$('#larger').onclick = () => {
  zoom = Math.min(2, (zoom || 0.8) * 1.25);
  graph();
};
$('#fit').onclick = () => {
  zoom = 0;
  graph();
  focusNode();
};
new ResizeObserver(() => {
  if (mode === 'write') graph();
}).observe($('#viewport'));
let returnMode = 'write';
function readFrom(path, companion = desk.companion(story), together = false) {
  returnMode = mode;
  mode = 'read';
  display(path, companion, together);
  const top = $('header').getBoundingClientRect().top;
  if (top < 0) $('header').scrollIntoView({ block: 'start' });
}
function display(path, companion, together = false) {
  const reading = mode === 'read',
    translating = mode === 'translate';
  $('#studio').hidden = mode !== 'write';
  $('#translator').hidden = !translating;
  $('#translate').hidden = reading;
  $('#translate').setAttribute('aria-pressed', String(translating));
  $('#translate').textContent = translating ? t('← Upraviť', '← Edit') : t('Preložiť', 'Translate');
  $('#reader').hidden = !reading;
  $('footer').hidden = mode !== 'write';
  $('#title').disabled = mode !== 'write';
  $('#play').hidden = translating;
  $('#play').textContent = reading
    ? guest
      ? '← Editor'
      : returnMode === 'translate'
        ? t('← Preklad', '← Translation')
        : t('← Upraviť', '← Edit')
    : t('Čítať →', 'Read →');
  $('#open').disabled = mode !== 'write';
  if (reading) {
    stopReader = mountReader(
      $('#reader'),
      story,
      sk,
      path,
      companion.story,
      together,
      companion.language,
      (title, language) => {
        $('#title').value = title;
        $('#title').lang = language;
      }
    );
  } else {
    stopReader?.();
    stopReader = null;
    $('#title').value = story.title;
    $('#title').lang = sk ? 'sk' : 'en';
    if (translating) desk.open(story, selected, stats.paths);
    else refresh();
  }
}
$('#translate').onclick = () => {
  if (mode === 'write') {
    mode = 'translate';
    display();
  } else if (mode === 'translate') {
    selected = desk.scene();
    mode = 'write';
    display();
    focusNode();
  }
};
$('#play').onclick = () => {
  if (mode === 'write') readFrom();
  else if (mode === 'read') {
    mode = returnMode;
    if (guest) {
      guest = false;
      story = draft();
      selected = story.start;
      $('#saved').textContent = t(
        'Zmeny sa uložia v prehliadači.',
        'Edits are saved in this browser.'
      );
    }
    display();
    if (mode === 'write') focusNode();
    else $('#edition-preview').focus({ preventScroll: true });
  }
};
addEventListener('keydown', (e) => {
  if (
    mode !== 'write' ||
    e.altKey ||
    !(e.ctrlKey || e.metaKey) ||
    /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
  )
    return;
  if (['z', 'y'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    $(e.shiftKey || e.key.toLowerCase() === 'y' ? '#redo' : '#undo').click();
  }
});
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
if (guest) {
  readFrom([], undefined, params.get('view') === 'parallel');
} else {
  display();
  if (params.get('view') === 'translate') $('#translate').click();
  save();
}
ready();
