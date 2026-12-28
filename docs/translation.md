# Dve vydania, jedna vetva · Two editions, one branch

Ink Trail 1.2.0 · 28 December 2026

## Vyskúšaj príbeh

Spusti [Jedenásť minút](http://127.0.0.1:4173/?lang=sk&book=signal) po lokálnom spustení cez `npm start`. Tento odkaz otvorí samostatnú čítačku. Nečíta ani neprepisuje koncept v prehliadači. Po stlačení **Editor** uvidíš svoj pôvodný rukopis.

1. Vyber **Vyjsť na nástupište**, potom prvú možnosť. Získaný príznak `light` rozsvieti lampy pri horskej stanici.
2. Klávesom **P** zobraz anglický preklad pod slovenským textom. **T** vymení poradie jazykov.
3. **B** nastaví záložku. Otvor denník cez **J** a vráť sa k prvému kroku. Lampy zhasnú. Klávesom **L** obnovíš aj rozhodnutia spred návratu.
4. V editore si pred výmenou rukopisu ulož **Zdroj JSON**. Potom vyber **Jedenásť minút**, nastav skúšobnú trasu **Ranný spoj** a prejdi zvýraznené scény.

![Dve jazykové verzie pri zapnutých lampách](parallel-1.2.webp)

## Prenes preklad

1. V editore zvoľ **Preložiť**. Výber SK → EN označuje jazyky. Texty napíšeš ručne alebo načítaš zo súboru. Obe vstavané ukážky už zahŕňajú hotový preklad.
2. Na ukážke skús zmeniť text v scéne **Svetlá v hmle**. **Čítať spolu** otvorí scénu po najkratšej dostupnej trase aj s predmetmi. Tlačidlom **Preklad** sa vráť k práci.
3. **Uložiť PO** funguje aj pri neúplnom preklade. Rozpracovaný preklad je len v pamäti stránky. Pred zatvorením alebo obnovením ho ulož. Po otvorení stránky načítaj svoj súbor cez **Načítať PO / JSON**.
4. V externom nástroji upravuj `msgstr`. Ponechaj pôvodné `msgid` a `msgctxt`. Pri importe sa existujúce znenie zachová, ak je položka prázdna, neaktuálna, neistá alebo neznáma. Pri neplatnom súbore sa nezmení nič.
5. Keď doplníš všetky polia, môžeš stiahnuť **Preklad JSON** alebo **Oba jazyky HTML**. Vo Windows prehrávači vyber súčasne zdroj a preklad JSON. Súbory môžeš aj pretiahnuť do okna. Prvý otvorený text má označenie A, druhý B. **T** ich vymení.

[Preklad na mobile](touch-translation-1.2.webp) · [Príbeh na mobile](signal-1.2.webp) · [Denník](journal-1.2.webp)

## English walkthrough

Start the [guest reader](http://127.0.0.1:4173/?lang=en&book=signal) with `npm start` running locally. This route makes no draft storage calls. **Editor** returns to the existing draft. Back it up with **Source JSON** before replacing it with a sample.

1. Choose **Eleven Minutes**, then **Translate**. The language selector labels the source and target. Write a translation yourself or load a file. The two samples come with complete texts in both languages.
2. Open **Lamps in the mist** in Contents. The passage and each available choice have separate contexts. **Read together** rehearses the scene with its required inventory. **T** swaps editions and **P** toggles the second reading.
3. **Save PO** also works for an unfinished translation. Save before closing the page. The translation lives in memory for the current editing session. Only the source manuscript uses the existing per-language draft slot.
4. Return a UTF-8 PO through **Import PO / JSON**. Changed source, fuzzy, empty and unknown entries are counted separately. **Next gap** focuses an incomplete field. **Undo** restores the last translation change, import or blank copy.
5. When complete, **Translated JSON** exports the same graph with new prose. Open both JSON files together in the Windows player. **Bilingual HTML** travels as a self-contained browser reader with no external assets.

![Source and target open together in the Windows player](editions-1.2.webp)

### What can safely change

A complete JSON pair must have the same starting ID, scene IDs and presence of nonblank passages. Every choice keeps its original order, destination, required flag and granted flag. Scenes can arrive in a different array order. The translator replaces only the book title, headings, passage text and choice labels. The editor keeps a separate session for each source revision. Editing a source sentence discards that sentence's translated value in the new revision. Unchanged contexts keep their values. Reusing an identifier for a different scene with identical text is indistinguishable from an unchanged sentence. Review meaning after structural changes.

A PO key such as `s21/choice/2/s23/-/-` identifies scene 21, the second source choice, its destination and the two optional flags. A missing flag is encoded as `-`. These are **source** positions. The route report instead counts **visible** options after inventory filtering. Repeated sentences with different contexts can have different translations. A scene with an empty passage has no body entry because an empty message ID is reserved for metadata.

The local editor accepts one source story JSON at a time, up to 1 MiB. Translation JSON also uses the 1 MiB limit. A PO file is limited to 2 MiB, 60,000 lines and 1,200 entries. This intentionally small reader handles UTF-8 singular context entries, translator comments, multiline strings, standard quote, backslash, tab and line-break escapes, and a matching target-language header when supplied. It ignores obsolete comments. It rejects plural entries, conflicting languages, unsupported escapes, duplicate contexts and malformed syntax. It merges only usable entries. Unsupported or overlong translations matching a source entry stop the import before any changes are applied.

The per-field limits count UTF-16 code units, consistent with HTML input limits. They are 80 for the book title, 64 for a scene title, 1,800 for prose and 96 for a choice. Flags remain literal author identifiers in the inventory and test report. Text quality and the meaning of repeated lines still need human review. Exports contain the story text, including unpublished passages. Inspect them before sharing. PO files returned by another tool may include translator metadata.

## Rehearsal sheet

The five endings of *Eleven Minutes* use the same visible choice numbers in both editions. The graph contains 17 scenes and 177 reachable scene/inventory pairs. Every reachable pair has a route to an ending. This is a reachability check. Readers can still choose to loop.

| English | Slovensky | ID | Choices |
| --- | --- | --- | --- |
| Applause | Potlesk | s33 | 1,1,3,1 |
| For her ears only | Do vlastných rúk | s34 | 1,1,3,2 |
| Out of service | Vyradené z prevádzky | s35 | 1,1,3,3 |
| A third voice | Tretí hlas | s36 | 3,1,3,1 |
| Morning service | Ranný spoj | s37 | 1,1,1,2,1 |

![Test route to Morning service](route-1.2.webp)

## Independent gettext check

For finished exports, [check_catalogue.py](../tools/check_catalogue.py) verifies the entries and contexts with Babel, rewrites lines at 44 columns in memory, compiles MO in memory and checks every contextual lookup with Python's GNUTranslations. It expects two valid story files from Ink Trail. The editor itself checks structure. The optional Python tool does not write any files.

Run in an environment containing Python 3.12 and Babel 2.19.0. For a Slovak source and English target, substitute the actual file paths.

```sh
python tools/check_catalogue.py story.json story-en.json story-en.po en
```

The check on 28 December 2026 used real Edge downloads. It verified 24 entries for *The Last Ferry* and 67 for *Eleven Minutes* in both directions, 182 in total. Independently rewrapped PO files were also imported back into the browser. The four JSON exports matched the normalized target stories exactly.

## References and scope

- [GNU gettext, PO structure](https://www.gnu.org/software/gettext/manual/gettext.pdf#page=27) and [entries with context](https://www.gnu.org/software/gettext/manual/gettext.pdf#page=32) informed the handling of metadata and repeated lines.
- [Godot localization with gettext](https://docs.godotengine.org/en/stable/tutorials/i18n/localization_using_gettext.html) and [internationalization](https://docs.godotengine.org/en/stable/tutorials/i18n/internationalizing_games.html) informed the separation of identifiers and translated labels. The native player consumes JSON. PO is exchanged in the editor.
- [Babel PO](https://babel.pocoo.org/en/latest/api/messages/pofile.html) and [MO](https://babel.pocoo.org/en/latest/api/messages/mofile.html) provided an independent reader, writer and compiler for the interchange checks.
- [W3C reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) and [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) informed the narrow-screen single column, touch controls and the compact contents selector.
- [Xbox text display](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) and [contrast](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) informed the dark reading surface, separate illustration area, text enlargement and focus treatment.

Both stories are fiction. The new English and Slovak story text, procedural station illustrations, UI, code, tests and documentation were developed with AI assistance. The web illustration uses inline SVG and CSS. The Windows illustration uses Godot drawing commands. The examples include no commissioned art, downloaded scenes, music or real participant data.
