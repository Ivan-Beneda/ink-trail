import type { Story, Session } from './story.ts';

// This function travels with the HTML export. Keep it independent of the
// editor, browser storage and external assets. Imported prose is always text.
export function mountReader(root: HTMLElement, story: Story, sk = false, initial: Session[] = []) {
  const t = (a: string, b: string) => (sk ? a : b);
  const select = (q: string) => root.querySelector<HTMLElement>(q)!;
  const scene = (id: string) => story.nodes.find((n) => n.id === id)!;
  const start = (): Session => ({ at: story.start, flags: [] });
  let trail = initial.length ? [...initial] : [start()],
    marker: Session[] = [];
  let journal = false,
    offset = 0;
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.className = 'harbor' + (quiet ? ' still' : '');
  const stars = Array.from(
    { length: 60 },
    (_, i) =>
      `<circle cx="${17 + ((i * 173) % 561)}" cy="${20 + ((i * i * 31 + 17 * i) % 211)}" r="${i % 4 === 0 ? 1.5 : 0.85}"/>`
  ).join('');
  const lights = Array.from(
    { length: 17 },
    (_, i) => `<rect x="${162 + i * 6}" y="${421 - ((i * 11) % 9)}" width="3" height="3"/>`
  ).join('');
  const reflections = Array.from(
    { length: 25 },
    (_, i) =>
      `<path d="M${154 + Math.sin(i * 37.8) * 26 - i * 0.7} ${436 + i * 3}h${7 + ((i * 19) % 26)}"/>`
  ).join('');
  root.innerHTML = `<svg class="coast" viewBox="0 0 600 650" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id="evening" x2="0" y2="1"><stop stop-color="#142d4b"/><stop offset=".62" stop-color="#875c70"/><stop offset="1" stop-color="#ffbb82"/></linearGradient>
 <linearGradient id="sea" x2="0" y2="1"><stop stop-color="#608096"/><stop offset="1" stop-color="#183448"/></linearGradient>
 <linearGradient id="beam" x1="0" x2="1"><stop stop-color="#ffe4a0" stop-opacity=".08"/><stop offset="1" stop-color="#ffe4a0" stop-opacity=".65"/></linearGradient>
 <radialGradient id="light"><stop stop-color="#ffe398" stop-opacity=".82"/><stop offset="1" stop-color="#ffe398" stop-opacity="0"/></radialGradient>
 </defs>
 <path fill="url(#evening)" d="M0 0H600V436H0Z"/><g fill="#f3e7d3">${stars}</g>
 <circle cx="168" cy="148" r="118" fill="url(#light)" opacity=".55"/>
 <circle cx="168" cy="148" r="61" fill="#ffefc6"/>
 <g fill="#fbc9a6" opacity=".27"><path d="M-25 291l98-9 24 2 44-12 71 9 91 5 35 5Z"/><path d="M127 174l36-7 11 2 29-8 71 7 11-2 60 8Z"/><path d="M364 132l111-11 13-7 52 3 62-2v17Z"/></g>
 <g fill="none" stroke="#1b3148" stroke-width="2.3" stroke-linecap="round"><path d="M139 249l10 4 9-6m23 22 12 3 9-7m34-15 8 3 7-6m-68-15 8 3 6-5m82 34 8 4 7-6"/></g>
 <path fill="#936474" d="M0 393l53-5 48 27 49-9 71-45 19 3 27-9 74 47 158-32 101-64v140H0Z"/>
 <path fill="#514a65" d="M0 390l71 18 123 12 39-12 107-8 82-30 70 13 111-46v96H0Z"/>
 <path fill="#38415b" d="M108 432l78-15 34-1 75-24 47 41Z"/><g fill="#fcc273">${lights}</g>
 <path fill="url(#sea)" d="M0 430H600V650H0Z"/>
 <g stroke="#c6dae2" stroke-width="1.6" opacity=".45"><path d="M27 441h65m143 7h34M3 468h42m23 17h42m-43 23h21m-5 24h118M12 553h76m55-80h42m25-11h55m-65 30h80m-8-56h54"/></g>
 <g stroke="#fdd483" stroke-width="2" opacity=".8">${reflections}</g>
 <g class="ferry"><path fill="#0c2537" d="M38 462h100l-20 13H52Z"/><path fill="#264051" d="M62 438h54v24H62Z"/><path fill="#0d2435" d="M57 434h64v5H57Zm34-27h3v27h-3Z"/><path stroke="#ffc172" stroke-width="8" d="M68 448h8m5 0h8m5 0h8m5 0h6"/><path d="M94 408l18 5-18 4Z" fill="#bb5442"/></g>
 <path fill="#a96c5a" d="M411 352h99v59h-99Z"/><path fill="#403349" d="M400 355l24-35h72l26 35Zm44-50h12v17h-12Zm42 50h24v53h-24Z"/><path stroke="#ffcd84" stroke-width="16" d="M426 375h9m8 0h9m8 0h8"/>
 <g class="beacon"><path class="beam" fill="url(#beam)" d="M382 195L-70 109v177Z"/></g>
 <path fill="#ffe2af" d="M360 209h47l30 199H326Z"/>
 <path fill="#b34b41" d="M351 264h65l10 61h-85Z"/>
 <path fill="#433249" opacity=".32" d="M388 208h19l30 200h-49Z"/>
 <path fill="#283244" d="M366 230h11v18h-11Zm-6 115h11v20h-11Zm8 29h20v34h-20Z"/>
 <path fill="#ffca78" d="M368 233h7v10h-7Zm-6 114h7v10h-7Z"/>
 <path fill="#16293a" d="M345 205h75v10h-75Zm6-34 32-27 33 27Zm31-40h3v20h-3Z"/>
 <path class="lamp" fill="#496071" d="M361 172h44v32h-44Z"/><path fill="none" stroke="#182e40" stroke-width="2" d="M360 171v34m24-34v34m21-34v34m-57-14h69m-69 0v15m69-15v15"/>
 <g class="beacon"><circle cx="383" cy="192" r="85" fill="url(#light)"/><circle cx="383" cy="192" r="10" fill="#fff5c9"/></g>
 <path fill="#112938" d="M-2 584l112-44 66-15 89-58 55-68 108 7 79-19 93-42v305H0Z"/>
 <path fill="#203d4c" d="M96 586l118-70 74-73 93-36-79 51 77 17-92 72Z"/>
 <path fill="none" stroke="#526778" stroke-width="3" d="M339 420h25m-41 8h28m-47 8h34m-48 12h38m-50 13h44m-58 14h50m-65 13h58"/>
 <path fill="none" stroke="#2c3041" stroke-width="4" d="M322 401v-27m-45 80v-28m196-27v-35m50 24v-34m50 7v-33"/>
 <path fill="none" stroke="#303143" stroke-width="2" d="M277 430q28-3 45-52m151-6q28 10 50-14 21 9 50-25"/>
 <path fill="#182f40" d="M90 627l69-55 114-27 74-55 133-25 69-37 51-6v228H0Z"/>
 <path fill="#0c2231" d="M0 629l116-20 162-15 35-33 113-20 119-46 55-43v198H0Z"/>
 <g fill="none" stroke="#435e6c" stroke-width="2" stroke-linecap="round"><path d="M277 593l5-25m1 19 8-11m74-27-4-42m5 40 14-27m41 14-6-21m14 21 5-31m50 9 9-20m2 16 1-30m13 24 6-23m4 20 12-10"/></g>
 <g fill="#c67b5e"><circle cx="361" cy="507" r="4"/><circle cx="434" cy="503" r="3"/><circle cx="496" cy="478" r="4"/></g>
 </svg>
 <div class="paper"><nav>
 <button id="journal">${t('Denník', 'Journal')} · J</button><button id="large" aria-label="${t('Veľké písmo', 'Large text')}" aria-pressed="false">A+</button>
 <button id="motion"></button></nav>
 <article id="page" tabindex="-1"></article>
 <div class="reader-tools">
 <button id="back" title="Backspace">${t('Späť', 'Back')}</button>
 <button id="again" title="R">${t('Odznova', 'Restart')}</button>
 <button id="mark" title="B">${t('Uložiť záložku', 'Set bookmark')}</button>
 <button id="load-mark" title="L">${t('Na záložku', 'Go to bookmark')}</button>
 </div>
 <div id="mark-label" role="status"></div>
 <small class="commands-hint">${t('1–6 voľba   ·   B záložka   ·   L načítať   ·   R odznova', '1–6 choose   ·   B bookmark   ·   L restore   ·   R restart')}</small>
 </div>`;
  const page = select('#page');
  const node = (type: string, value: string) => {
    const el = document.createElement(type);
    el.textContent = value;
    page.append(el);
    return el;
  };
  const option = (number: string, title: string, action: () => void) => {
    const button = node('button', '');
    button.className = 'pick';
    const badge = document.createElement('span');
    badge.textContent = number;
    button.append(badge, document.createTextNode(title));
    button.onclick = action;
  };

  const markerStatus = () => {
    select('#mark-label').textContent = marker.length
      ? t('Záložka do zatvorenia', 'Session bookmark') + ' · ' + scene(marker.at(-1)!.at).title
      : '';
    (select('#load-mark') as HTMLButtonElement).disabled = !marker.length;
  };
  const showMotion = () => {
    select('#motion').textContent = root.classList.contains('still')
      ? t('Spustiť pohyb', 'Resume motion')
      : t('Zastaviť pohyb', 'Pause motion');
  };
  function render(focus = true) {
    const state = trail.at(-1)!,
      current = scene(state.at);
    root.classList.toggle('illuminated', state.flags.includes('light'));
    select('#journal').textContent = journal
      ? t('Čítať · Esc', 'Read · Esc')
      : t('Denník · J', 'Journal · J');
    select('#journal').setAttribute('aria-expanded', String(journal));
    (select('#back') as HTMLButtonElement).disabled = !journal && trail.length === 1;
    markerStatus();
    page.replaceChildren();
    node('small', story.title + '   /   ' + String(trail.length).padStart(2, '0'));
    node('h2', journal ? t('Denník', 'Journal') : current.title);
    if (journal) {
      node(
        'p',
        t(
          'Výberom kroku obnovíš jeho rozhodnutia aj predmety.',
          'Pick a step to restore its choices and inventory.'
        )
      );
      if (offset)
        option('↑', t('Novšie', 'Newer'), () => {
          offset -= 48;
          render();
        });
      for (let i = trail.length - offset - 1; i >= Math.max(0, trail.length - offset - 48); i--) {
        const entry = trail[i];
        option(
          String(i + 1).padStart(2, '0'),
          scene(entry.at).title + (entry.flags.length ? '  ·  ' + entry.flags.join(', ') : ''),
          () => {
            trail = trail.slice(0, i + 1);
            journal = false;
            render();
          }
        );
      }
      if (offset + 48 < trail.length)
        option('↓', t('Staršie', 'Older'), () => {
          offset += 48;
          render();
        });
    } else {
      if (current.text) node('p', current.text);
      if (state.flags.length)
        node(
          'div',
          t('Predmety', 'Inventory') + '    /    ' + state.flags.join('  ·  ')
        ).className = 'inventory';
      const choices = current.choices.filter((c) => !c.require || state.flags.includes(c.require));
      choices.forEach((c, i) =>
        option(String(i + 1), c.label, () => {
          const flags = c.give ? [...new Set([...state.flags, c.give])].sort() : [...state.flags];
          trail.push({ at: c.to, flags });
          render();
        })
      );
      if (!choices.length)
        node(
          'strong',
          current.choices.length
            ? t(
                'Všetky voľby sú zamknuté. Vráť sa o krok.',
                'All choices are locked. Try an earlier step.'
              )
            : t('Koniec', 'The end')
        );
    }
    if (focus) {
      page.focus({ preventScroll: true });
      const area = page.getBoundingClientRect();
      if (area.top < 0 || area.top > innerHeight * 0.65) page.scrollIntoView({ block: 'start' });
    }
  }
  select('#large').onclick = () => {
    const large = root.classList.toggle('large');
    select('#large').textContent = large ? 'A−' : 'A+';
    select('#large').setAttribute('aria-pressed', String(large));
  };
  select('#motion').onclick = () => {
    root.classList.toggle('still');
    showMotion();
  };
  select('#journal').onclick = () => {
    journal = !journal;
    offset = 0;
    render();
  };
  select('#again').onclick = () => {
    trail = [start()];
    journal = false;
    render();
  };
  select('#back').onclick = () => {
    if (!journal && trail.length > 1) trail.pop();
    journal = false;
    render();
  };
  select('#mark').onclick = () => {
    marker = [...trail];
    markerStatus();
  };
  select('#load-mark').onclick = () => {
    if (marker.length) {
      trail = [...marker];
      journal = false;
      render();
    }
  };
  function key(event: KeyboardEvent) {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.repeat ||
      /INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement)?.tagName)
    )
      return;
    const lookup: Record<string, string> = {
      j: '#journal',
      b: '#mark',
      l: '#load-mark',
      r: '#again',
      m: '#motion',
      backspace: '#back',
      '+': '#large',
      '-': '#large',
      '=': '#large',
    };
    const key = event.key.toLowerCase();
    if (key === 'escape' && journal) lookup.escape = '#journal';
    const chosen = lookup[key]
      ? select(lookup[key])
      : !journal && /^[1-6]$/.test(key)
        ? page.querySelectorAll<HTMLButtonElement>('.pick')[+key - 1]
        : null;
    if (chosen) {
      event.preventDefault();
      chosen.click();
    }
  }
  window.addEventListener('keydown', key);
  showMotion();
  render(false);
  return () => {
    window.removeEventListener('keydown', key);
    root.replaceChildren();
  };
}

export const readerLayout = `
.harbor{position:relative;isolation:isolate;overflow:hidden;background:#0b1c29;color:#f5eddc;min-height:630px;font:500 16px/1.45 Figtree,"Segoe UI",sans-serif}
.harbor *{box-sizing:border-box}
.harbor .coast{display:block;position:absolute;inset:0 0 0 auto;width:53%;height:100%;max-height:900px;z-index:-2}
.harbor:after{content:"";position:absolute;z-index:-1;inset:0;background:linear-gradient(90deg,#0b1c29 47%,transparent 65%),linear-gradient(0deg,#0b1c29,transparent 11%)}
.harbor .paper{width:53%;max-width:760px;padding:38px 0 46px 5.3%;overflow-wrap:anywhere}
.harbor nav,.harbor .reader-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.harbor button{font:600 15px/1.4 Figtree,"Segoe UI",sans-serif;min-height:42px;padding:9px 13px;border:1px solid #426276;background:#122e41;color:#e5ebe8;border-radius:4px;cursor:pointer;touch-action:manipulation}
.harbor button:hover:enabled,.harbor button[aria-pressed=true]{color:#ffdc95;border-color:#ffc978;background:#244355;filter:none}
.harbor button:focus-visible{outline:3px solid #ffc978;outline-offset:3px}
.harbor button:disabled{opacity:.52;cursor:default}
.harbor #page{margin:40px 0 26px;scroll-margin-top:14px;outline:none}
.harbor #page small,.harbor strong,.harbor .inventory{font-size:14px;letter-spacing:.1em;line-height:1.55;text-transform:uppercase;color:#ffce84;font-weight:650}
.harbor #page h2{color:#fff0d4;font:500 clamp(40px,4.2vw,62px)/1.12 Lora,Georgia,serif;letter-spacing:-.04em;margin:11px 0 19px}
.harbor #page p{font:400 21px/1.58 Lora,Georgia,serif;color:#f3eee1;white-space:pre-wrap;margin:0 0 24px}
.harbor #page .pick{display:grid;grid-template-columns:minmax(30px,max-content) minmax(0,1fr);align-items:center;gap:9px;width:100%;text-align:left;font-size:19px;font-weight:500;line-height:1.44;padding:13px 15px;background:#1a3b4e;margin:11px 0;overflow-wrap:anywhere}
.harbor #page .pick:hover{background:#234e62}
.harbor #page .pick span{color:#ffcd84;font-size:16px;line-height:1.1;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.harbor .inventory{margin:-6px 0 18px;font-size:15px;text-transform:none;letter-spacing:0}
.harbor #mark-label:not(:empty){font-size:15px;margin-top:12px;color:#ffce84}
.harbor .commands-hint{display:block;font-size:14px;line-height:1.6;margin-top:14px;color:#b1c5d3}
.harbor.large #page p,.harbor.large #page .pick{font-size:26px}
.harbor.large #page h2{font-size:clamp(48px,5vw,70px)}
.harbor .beacon{opacity:0}
.harbor.illuminated .beacon{opacity:1}
.harbor.illuminated .lamp{fill:#ffcb6e}
.harbor:not(.still) .ferry{animation:roll 6s ease-in-out infinite alternate;transform-origin:84px 470px}
.harbor:not(.still) .beam{animation:sweep 7s ease-in-out infinite alternate;transform-origin:382px 192px}
@keyframes roll{to{transform:translate(6px,3px) rotate(3deg)}}
@keyframes sweep{from{transform:rotate(8deg)}to{transform:rotate(-13deg)}}
@media(max-width:820px){
 .harbor .paper{padding:27px 0 32px 3.5%;width:57%}
 .harbor #page p,.harbor #page .pick{font-size:18px}
 .harbor button{padding:8px 10px}
 .harbor:after{background:linear-gradient(90deg,#0b1c29 51%,transparent 68%)}
}
@media(max-width:690px){
 .harbor{min-height:0}
 .harbor .coast{width:100%;height:auto;top:auto;bottom:-12vw}
 .harbor:after{background:linear-gradient(180deg,#0b1c29 calc(100% - 90vw),transparent calc(100% - 55vw))}
 .harbor .paper{width:100%;padding:18px 5% 82vw}
 .harbor nav,.harbor .reader-tools{gap:6px}
 .harbor button{font-size:14px;min-height:44px}
 .harbor #page{margin:24px 0 17px}
 .harbor #page h2{font-size:36px;margin:6px 0 12px}
 .harbor #page p{margin-bottom:18px}
 .harbor #page .pick{font-size:17px;padding:11px 13px;grid-template-columns:minmax(24px,max-content) minmax(0,1fr)}
 .harbor .commands-hint{display:none}
}
@media(max-width:387px){.harbor .reader-tools{display:grid;grid-template-columns:1fr 1fr}}
`;
