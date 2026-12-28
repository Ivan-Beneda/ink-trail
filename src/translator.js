import { $, sk, t, download } from './ui.js';
import { normalize, standalone } from './story.ts';
import { keep, paired, segments, translate, valid } from './edition.ts';
import { catalogue, maxBytes, readCatalogue } from './catalogue.ts';

export const deskLayout = `<section id="translator" hidden>
 <div class="edition-tools row">
   <h2>${t('Preklad', 'Translation')}</h2>
   <select id="edition-language" aria-label="${t('Označenie jazykov originálu a prekladu', 'Source and translation language labels')}">
     <option value="sk">SK → EN</option><option value="en">EN → SK</option>
   </select>
   <span id="edition-count"></span>
   <progress id="edition-progress" aria-labelledby="edition-count"></progress>
   <button id="edition-undo">${t('Späť', 'Undo')}</button>
   <button id="edition-empty">${t('Prázdna verzia', 'Blank copy')}</button>
   <button id="edition-next">${t('Ďalší chýbajúci', 'Next gap')} ↓</button>
 </div>
 <div class="proof">
   <div class="contents">
    <h3>${t('Obsah', 'Contents')}</h3>
    <select id="edition-scene" aria-label="${t('Prekladaná scéna', 'Scene to translate')}"></select>
    <nav id="edition-list" aria-label="${t('Scény na preklad', 'Scenes to translate')}"></nav>
    <p>${t('Výber mení označenia jazykov. Preklad pripravuješ ručne alebo načítaš zo súboru.', 'The language selector sets labels. Write your own translation or import a file.')}</p>
   </div>
   <div class="spread">
     <div class="running-head">
       <div><i id="edition-code"></i><strong id="edition-source"></strong></div>
       <div><strong id="edition-target"></strong><button id="edition-preview">${t('Čítať spolu', 'Read together')} →</button></div>
     </div>
     <div id="edition-fields"></div>
   </div>
 </div>
 <div class="edition-bottom">
   <p role="status" id="edition-message"></p>
   <div class="edition-download row">
    <p>${t('Preklad ostáva v pamäti iba do obnovenia stránky. Aj rozpracovanú verziu si ulož ako PO.', 'The translation lasts until reload. Save a PO file to keep work in progress.')}</p>
    <input type="file" id="edition-file" hidden accept=".po,.json,application/json,text/x-gettext-translation">
    <button id="edition-import">${t('Načítať PO / JSON', 'Import PO / JSON')}</button>
    <button id="edition-po">${t('Uložiť PO', 'Save PO')} ↓</button>
    <button id="edition-json">${t('Preklad JSON', 'Translated JSON')} ↓</button>
    <button id="edition-html">${t('Oba jazyky HTML', 'Bilingual HTML')} ↓</button>
   </div>
   <details>
    <summary>${t('Ako preniesť preklad do iného programu', 'How to exchange translations')}</summary>
    <p>${t('V súbore PO uprav iba msgstr. Po návrate sa použijú iba hotové preklady so zhodným msgid a msgctxt. Nejasné, staré a prázdne položky sa preskočia. Text prekladu sa neprenáša do lokálneho konceptu.', 'Edit only msgstr in the PO. A return import uses finished entries with matching msgid and msgctxt. Fuzzy, outdated and empty entries are skipped. The translation stays separate from the local source draft.')}</p>
    <p>${t('Súbor JSON musí zachovať začiatok, identifikátory scén, poradie volieb aj podmienky. Po doplnení všetkých polí môžeš v Godote otvoriť oba súbory JSON naraz alebo čítať dvojjazyčné HTML bez internetu.', 'A JSON companion must keep the start, scene IDs, choice order and conditions. Complete all entries to open the two JSON files together in Godot or read the bilingual HTML file offline.')}</p>
   </details>
 </div>
</section>`;

const errors = {
  structure: t(
    'Nezhoduje sa vetvenie alebo podmienky. Otvor druhú verziu toho istého príbehu.',
    'The branches or rules differ. Choose a translation of the same story.'
  ),
  syntax: t('Nepodarilo sa prečítať zápis PO.', 'The PO syntax could not be read.'),
  duplicate: t('Duplicitný kontext v súbore PO.', 'Duplicate context in the PO file.'),
  escape: t('Súbor používa nepodporované únikové znaky.', 'Unsupported escape sequence.'),
  context: t(
    'Položky PO potrebujú kontext tohto príbehu.',
    'PO entries need matching story contexts.'
  ),
  encoding: t('Použi kódovanie UTF-8.', 'Use UTF-8 encoding.'),
  language: t(
    'Cieľový jazyk PO sa nezhoduje s výberom.',
    'PO target language differs from the selection.'
  ),
  plural: t(
    'Editor spracúva iba texty bez množných tvarov.',
    'Only singular entries are supported.'
  ),
  size: t(
    'Skontroluj veľkosť súboru. PO môže mať 2 MiB, JSON 1 MiB.',
    'Check file size. Limits are 2 MiB for PO and 1 MiB for JSON.'
  ),
  text: t(
    'Text je pridlhý alebo obsahuje nepovolený znak.',
    'A string is too long or contains an unsupported character.'
  ),
};
const labels = {
  book: t('Názov knihy', 'Book title'),
  heading: t('Názov scény', 'Scene title'),
  passage: t('Text', 'Passage'),
  choice: t('Voľba', 'Choice'),
};

export function translator(samples, play) {
  const editions = new WeakMap();
  const menu = $('#edition-scene'),
    heading = $('#edition-language'),
    list = $('#edition-list'),
    page = $('#edition-fields');
  let source, rows, scene, session, reachable;
  const target = () => (session.language === 'sk' ? 'en' : 'sk');
  function state(book) {
    if (!editions.has(book)) {
      let values = new Map(),
        language = sk ? 'sk' : 'en';
      const text = JSON.stringify(book);
      for (const sample of samples) {
        const code =
          JSON.stringify(sample.sk) === text
            ? 'sk'
            : JSON.stringify(sample.en) === text
              ? 'en'
              : null;
        if (!code) continue;
        language = code;
        values = paired(book, code === 'en' ? sample.sk : sample.en);
        break;
      }
      editions.set(book, { values, language, history: [] });
    }
    return editions.get(book);
  }
  function inherit(old, next) {
    const previous = state(old);
    editions.set(next, {
      language: previous.language,
      values: keep(old, next, previous.values),
      history: [],
    });
  }
  function companion(book) {
    const current = state(book);
    const complete = segments(book).every((row) => valid(row, current.values.get(row.key) ?? ''));
    return { language: current.language, story: complete ? translate(book, current.values) : null };
  }
  function message(text, warning = false) {
    $('#edition-message').textContent = text;
    $('#edition-message').classList.toggle('issue', warning);
  }
  function record() {
    session.history.push({ values: new Map(session.values), language: session.language, scene });
    if (session.history.length > 36) session.history.shift();
    $('#edition-undo').disabled = false;
  }
  const done = (row) => valid(row, session.values.get(row.key) ?? '');
  function count() {
    const completed = rows.filter(done).length;
    const complete = completed === rows.length;
    const remaining = new Set(rows.filter((r) => !done(r)).map((r) => r.node));
    $('#edition-count').textContent =
      completed + ' / ' + rows.length + ' ' + t('položiek', 'entries');
    $('#edition-progress').max = rows.length;
    $('#edition-progress').value = completed;
    for (const id of ['#edition-json', '#edition-html']) $(id).disabled = !complete;
    $('#edition-next').disabled = complete;
    $('#edition-preview').disabled = !complete || !reachable.has(scene);
    $('#edition-undo').disabled = !session.history.length;
    source.nodes.forEach((s, i) => {
      const complete = !remaining.has(s.id);
      const button = list.children[i];
      button.dataset.ready = String(complete);
      button.lastElementChild.textContent = complete ? '✓' : '○';
      button.setAttribute('aria-current', String(s.id === scene));
      menu.options[i].textContent = (complete ? '✓ ' : '○ ') + s.title;
    });
    for (const element of page.querySelectorAll('textarea')) {
      const row = rows[Number(element.dataset.row)];
      const valid = done(row);
      const wrap = element.closest('.phrase');
      wrap.classList.toggle('gap', !valid);
      wrap.querySelector('output').textContent = element.value.length + ' / ' + row.limit;
      element.setAttribute('aria-invalid', String(!!element.value && !valid));
    }
    return complete;
  }
  function hint() {
    const complete = count();
    if (!complete)
      message(
        t(
          'Doplň chýbajúce položky pre náhľad a vývoz oboch jazykov. PO môžeš uložiť aj teraz.',
          'Fill missing entries to preview or export both languages. You can save the PO now.'
        )
      );
    else if (!reachable.has(scene))
      message(
        t(
          'Scéna nie je dostupná zo začiatku príbehu.',
          'This scene cannot be reached from the opening.'
        )
      );
    else
      message(
        t(
          'Vetvenie ostáva rovnaké. V čítačke prepínaj jazyky klávesom T.',
          'Branching is preserved. Switch languages with T in the reader.'
        )
      );
  }
  function show(id, focus = false) {
    scene = id;
    menu.value = id;
    heading.value = session.language;
    const position = source.nodes.findIndex((n) => n.id === scene);
    $('#edition-code').textContent = String(position + 1).padStart(2, '0');
    $('#edition-source').textContent =
      t('Originál', 'Original') + ' · ' + session.language.toUpperCase();
    $('#edition-target').textContent = t('Preklad', 'Translation') + ' · ' + target().toUpperCase();
    page.replaceChildren();
    rows.forEach((row, index) => {
      if (row.node !== scene) return;
      const item = document.createElement('div'),
        label = document.createElement('label');
      item.className = 'phrase ' + row.kind;
      const left = document.createElement('div'),
        name = document.createElement('span'),
        text = document.createElement('p');
      name.textContent =
        labels[row.kind] +
        (row.slot >= 0 ? ' ' + (row.slot + 1) + ' → ' + row.key.split('/')[3] : '');
      name.className = 'leaf-title';
      text.textContent = row.source;
      text.lang = session.language;
      text.dir = 'auto';
      left.append(name, text);
      const input = document.createElement('textarea'),
        counter = document.createElement('output');
      input.id = 'prose-' + index;
      input.dataset.row = index;
      input.dataset.context = row.key;
      input.lang = target();
      input.dir = 'auto';
      input.maxLength = row.limit;
      input.rows =
        row.kind === 'passage' ? Math.min(11, Math.max(3, Math.ceil(row.source.length / 49))) : 1;
      input.value = session.values.get(row.key) ?? '';
      input.placeholder = t('Doplň preklad', 'Add translation');
      input.setAttribute('aria-label', name.textContent + ' · ' + target().toUpperCase());
      input.setAttribute('aria-describedby', input.id + '-source');
      text.id = input.id + '-source';
      let recorded = false;
      const resize = () => {
        input.style.height = 'auto';
        const min = row.kind === 'passage' ? 99 : 42;
        input.style.height = Math.max(min, Math.min(385, input.scrollHeight + 3)) + 'px';
      };
      input.onblur = () => {
        recorded = false;
      };
      input.oninput = () => {
        if (!recorded) {
          record();
          recorded = true;
        }
        session.values.set(row.key, input.value);
        resize();
        hint();
      };
      counter.setAttribute('for', input.id);
      label.htmlFor = input.id;
      label.append(input, counter);
      item.append(left, label);
      page.append(item);
      resize();
    });
    hint();
    const here = list.children[position];
    if (
      here.offsetTop < list.scrollTop ||
      here.offsetTop + here.offsetHeight > list.scrollTop + list.clientHeight
    )
      list.scrollTop = Math.max(0, here.offsetTop - 48);
    if (focus) {
      const block = $('.running-head');
      if (block.getBoundingClientRect().top < 0) block.scrollIntoView({ block: 'start' });
    }
  }
  function open(book, id, paths) {
    source = book;
    rows = segments(book);
    session = state(book);
    reachable = paths;
    menu.replaceChildren();
    list.replaceChildren();
    source.nodes.forEach((node, index) => {
      menu.append(new Option(node.title, node.id));
      const button = document.createElement('button');
      button.type = 'button';
      const no = document.createElement('span');
      no.textContent = String(index + 1).padStart(2, '0');
      const name = document.createElement('span');
      name.textContent = node.title;
      button.append(no, name, document.createElement('span'));
      button.onclick = () => show(node.id, true);
      list.append(button);
    });
    show(id);
  }
  menu.onchange = () => show(menu.value, true);
  heading.onchange = () => {
    record();
    session.language = heading.value;
    show(scene);
  };
  $('#edition-preview').onclick = () =>
    play(scene, translate(source, session.values), session.language);
  $('#edition-next').onclick = () => {
    const row = rows.find((r) => r.node === scene && !done(r)) ?? rows.find((r) => !done(r));
    if (!row) return;
    show(row.node, true);
    $('#prose-' + rows.indexOf(row)).focus();
  };
  $('#edition-undo').onclick = () => {
    const prior = session.history.pop();
    if (!prior) return;
    session.values = prior.values;
    session.language = prior.language;
    show(prior.scene);
    message(t('Posledná zmena prekladu je späť.', 'Undid the last translation change.'));
  };
  $('#edition-empty').onclick = () => {
    record();
    session.values = new Map();
    show(source.start, true);
    message(
      t(
        'Prázdna verzia. Tlačidlom Späť obnovíš poslednú.',
        'Blank copy. Undo restores the previous version.'
      )
    );
  };
  const problem = (err) =>
    message(
      errors[err.message] ??
        t(
          'Neplatný súbor prekladu. Zmeny sa nepoužili.',
          'Invalid translation file. No changes were made.'
        ),
      true
    );
  $('#edition-po').onclick = () => {
    try {
      download(
        'story-' + target() + '.po',
        catalogue(source, session.values, target()),
        'text/x-gettext-translation;charset=utf-8'
      );
    } catch (error) {
      problem(error);
    }
  };
  $('#edition-json').onclick = () =>
    download(
      'story-' + target() + '.json',
      JSON.stringify(translate(source, session.values), null, 2),
      'application/json'
    );
  $('#edition-html').onclick = () =>
    download(
      'story-bilingual.html',
      standalone(source, sk, translate(source, session.values), session.language),
      'text/html;charset=utf-8'
    );
  $('#edition-import').onclick = () => $('#edition-file').click();
  $('#edition-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const origin = session;
    try {
      const po = /\.po$/i.test(file.name);
      if (!po && !/\.json$/i.test(file.name)) throw Error('type');
      if (file.size > (po ? maxBytes : 1048576)) throw Error('size');
      const bytes = await file.arrayBuffer();
      if (origin !== session || $('#translator').hidden) return;
      let text;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        throw Error('encoding');
      }
      if (po) {
        const { values, counts: c } = readCatalogue(text, source, session.values, target());
        if (c.loaded) {
          record();
          session.values = values;
          show(scene);
        }
        message(
          t('Načítané ', 'Imported ') +
            c.loaded +
            ' · ' +
            t('prázdne ', 'empty ') +
            c.empty +
            ' · ' +
            t('neisté ', 'fuzzy ') +
            c.fuzzy +
            ' · ' +
            t('zmenené ', 'outdated ') +
            c.stale +
            ' · ' +
            t('neznáme ', 'unknown ') +
            c.unknown,
          c.loaded === 0
        );
      } else {
        const values = paired(source, normalize(JSON.parse(text)));
        record();
        session.values = values;
        show(scene);
        message(
          t(
            'Preklad JSON má zhodné scény, voľby aj podmienky.',
            'Translation JSON matches the source scenes, choices and rules.'
          )
        );
      }
    } catch (error) {
      problem(error);
    }
  };
  return { open, companion, inherit, scene: () => scene };
}
