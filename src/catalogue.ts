import type { Story } from './story.ts';
import { segments, within, type Texts } from './edition.ts';

export const maxBytes = 2 * 1024 * 1024;

// UTF-8 gettext singular entries. JSON string quoting is identical to
// this subset of PO escaping for the supported plain-text characters.
export function catalogue(source: Story, values: Texts, language: 'sk' | 'en') {
  const quote = (s: string) => JSON.stringify(s);
  const header = [
    'Project-Id-Version: Ink Trail 1.2',
    'Language: ' + language,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
  ];
  const lines = [
    '# Ink Trail. Keep message contexts unchanged.',
    'msgid ""',
    'msgstr ""',
    ...header.map((s) => quote(s + '\n')),
    '',
  ];
  for (const row of segments(source)) {
    const value = values.get(row.key) ?? '';
    if (!within(row, row.source) || !within(row, value)) throw Error('text');
    lines.push(
      '#. ' + row.kind + ' / ' + row.node + ' / ' + row.limit + ' UTF-16 units',
      'msgctxt ' + quote(row.key),
      'msgid ' + quote(row.source),
      'msgstr ' + quote(value),
      ''
    );
  }
  return lines.join('\n') + '\n';
}

type Field = 'msgctxt' | 'msgid' | 'msgstr';
type Message = Partial<Record<Field, string>> & { fuzzy: boolean };
function parse(text: string) {
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)
    throw Error('size');
  const rows = text.replace(/^\ufeff/, '').split(/\r\n|\n|\r/);
  if (rows.length > 60000) throw Error('size');
  const messages = new Map<string, Message>();
  let header: string | undefined,
    entry: Message = { fuzzy: false },
    field: Field | null = null;
  function flush() {
    if (!field) {
      entry = { fuzzy: false };
      return;
    }
    if (field !== 'msgstr' || entry.msgid === undefined || entry.msgstr === undefined)
      throw Error('syntax');
    if (entry.msgid === '' && entry.msgctxt === undefined) {
      if (header !== undefined) throw Error('duplicate');
      header = entry.msgstr;
      const charset = /charset\s*=\s*([^\s;]+)/i.exec(header)?.[1];
      if (charset && !/^utf-?8$/i.test(charset)) throw Error('encoding');
    } else {
      const key = entry.msgctxt;
      if (!key || !entry.msgid) throw Error('context');
      if (messages.has(key)) throw Error('duplicate');
      if (messages.size >= 1200) throw Error('size');
      messages.set(key, entry);
    }
    field = null;
    entry = { fuzzy: false };
  }
  function unquote(s: string) {
    if (s.length > 16384 || s[0] !== '"' || s.at(-1) !== '"') throw Error('syntax');
    // Reject unsupported escapes rather than silently changing the prose.
    for (let i = 1; i < s.length - 1; i++) {
      if (s[i] === '\\' && !['\\', '"', 'n', 'r', 't'].includes(s[++i])) throw Error('escape');
    }
    let value;
    try {
      value = JSON.parse(s);
    } catch {
      throw Error('syntax');
    }
    if (typeof value !== 'string') throw Error('syntax');
    return value;
  }
  for (const line of rows) {
    const s = line.trim();
    if (!s) {
      flush();
      continue;
    }
    if (s.startsWith('#')) {
      if (field) flush();
      if (
        /^#,/.test(s) &&
        s
          .slice(2)
          .split(',')
          .some((v) => v.trim() === 'fuzzy')
      )
        entry.fuzzy = true;
      continue;
    }
    if (s[0] === '"') {
      if (!field) throw Error('syntax');
      entry[field] += unquote(s);
      if (entry[field]!.length > 16384) throw Error('size');
      continue;
    }
    if (/^msgid_plural|^msgstr\[/.test(s)) throw Error('plural');
    const parts = /^(msgctxt|msgid|msgstr)\s+(.+)$/.exec(s);
    if (!parts) throw Error('syntax');
    const key = parts[1] as Field;
    if (field === 'msgstr' && key !== 'msgstr') flush();
    if (
      (key === 'msgctxt' && field) ||
      (key === 'msgid' && field && field !== 'msgctxt') ||
      (key === 'msgstr' && field !== 'msgid')
    )
      throw Error('syntax');
    field = key;
    entry[key] = unquote(parts[2]);
  }
  flush();
  if (!messages.size) throw Error('context');
  const language = /^Language:\s*([a-zA-Z]{2,3})/im.exec(header ?? '')?.[1].toLowerCase();
  return { messages, language };
}

// Atomic merge. Never replace a reviewed translation with an obsolete,
// empty, fuzzy, overlong or structurally incompatible entry.
export function readCatalogue(text: string, source: Story, previous: Texts, target: 'sk' | 'en') {
  const { messages, language } = parse(text);
  if (language && language !== target) throw Error('language');
  const values = new Map(previous),
    fields = new Map(segments(source).map((s) => [s.key, s]));
  const counts = { loaded: 0, empty: 0, fuzzy: 0, stale: 0, unknown: 0 };
  for (const [key, entry] of messages) {
    const row = fields.get(key);
    if (!row) {
      counts.unknown++;
      continue;
    }
    if (row.source !== entry.msgid) {
      counts.stale++;
      continue;
    }
    if (entry.fuzzy) {
      counts.fuzzy++;
      continue;
    }
    const value = entry.msgstr!;
    if (!value.trim()) {
      counts.empty++;
      continue;
    }
    if (!within(row, value)) throw Error('text');
    values.set(key, value);
    counts.loaded++;
  }
  if (counts.unknown === messages.size) throw Error('context');
  return { values, counts };
}
