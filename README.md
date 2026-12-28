# Ink Trail

Write and translate branching stories. Rehearse a route, inspect every reachable inventory and play the result in a browser or the Godot 4 player.

*Eleven Minutes* follows two sisters through the last shift at a mountain transmitter. The story has 17 scenes and five endings. *The Last Ferry* has seven scenes, a loop and three endings. Both are available in Slovak and English.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=ink-trail&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=ink-trail) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![Eleven Minutes at the illuminated station in the web reader](docs/station-1.2.webp)

## Translate a scene

[Slovenský návod aj anglická dokumentácia](docs/translation.md) · [Read both editions](http://127.0.0.1:4173/?lang=en&book=signal&view=parallel) after starting the local server.

1. Back up the current manuscript with **Source JSON**. Choose **Eleven Minutes** and **Translate**. Select **Lamps in the mist** in Contents.
2. Edit the translated heading and choose **Read together**. Press **T** to swap languages while keeping the lamps lit. **P** toggles the second reading.
3. Return to Translation. Save a PO before reloading. The translation lives in memory. Load the reviewed PO, then export a second JSON or an offline bilingual reader. Open the two JSON files together in the Windows player.

![Bilingual translation desk with contextual choices](docs/translator-1.2.webp)

The [translation guide](docs/translation.md) explains how the editor matches contexts, what happens when the source changes, the supported gettext subset and how to verify every entry independently with Babel and GNUTranslations.

## Rehearse a branch

Start with **The Last Ferry**.

1. Choose **Into the light** under **Test route**. The map highlights a shortest route to that ending. Select **On board** and **Read from this scene**. The player starts with the lamp lit. Other paths can reach the same boat carrying a token.
2. Set a bookmark with **B**, open the journal with **J**, rewind to the pier and take the other path. Press **L** to recover the bookmark, including earlier decisions. **R** restarts with a clean inventory. The current bookmark lasts until the reader closes or another story opens.
3. Return to the editor. Use **+ Scene** to link a new passage, change choice order with the up arrow, and set a requirement that nobody can obtain. The audit identifies the affected passage. A locked passage and a genuine ending have different labels.
4. Save the source as JSON, download a test log, or export the same [reader](src/reader.ts) inside an offline HTML file. The editor keeps one local draft per language and an undo stack for the current editing session. Back up changes as JSON before replacing a draft.

![Web reader with the lighthouse illuminated and a session bookmark](docs/reader-1.2.webp)

### Try an extra ending

Load [The keeper’s note](docs/the-last-ferry.json) into the editor or the Windows player. This edited version adds a fourth ending to the seven-scene sample. Its [test log](docs/story-routes.txt) includes the four shortest routes. Try `2,1,3`. At the boat, the third visible choice requires light. Arriving with only a token leaves two choices.

## How it works

The [story engine](src/story.ts) validates the graph, then searches scene and inventory pairs breadth-first. It records the incoming transition that first reached each state, including both its original index and its number after the inventory check. The test log uses the visible number. Reverse traversal from endings identifies states without an exit. A scene can be safe with one inventory and trapped with another. Each test case is a shortest example for that scene and outcome. The audit covers reachable states, with a bound of 64 × 256 states. It cannot judge prose, intent or the quality of a story.

The [Godot runtime](Godot/story.gd) interprets the same JSON as data. [The player](Godot/reader.gd) draws the harbour, boat, birds and sky procedurally. The lighthouse beam depends on the `light` flag. The [mountain station](Godot/signal.gd) in *Eleven Minutes* has a moving gondola, snowfall, aurora and a radio mast. Switching on the lamps changes the walkway and radio signal. Both players offer text enlargement and a motion toggle. The browser respects the system preference for reduced motion. The exporter escapes script boundaries and displays imported prose as text.

## Run locally

Use Node.js 24 or newer. From the repository root run

```sh
npm ci
npm run check
npm test
npx playwright install chromium
npm run test:browser
npm start
```

Open [English](http://127.0.0.1:4173/) or [Slovak](http://127.0.0.1:4173/?lang=sk). Use `?view=translate` to open the translation desk. The guest links [Eleven Minutes](http://127.0.0.1:4173/?lang=en&book=signal) and [Posledný prívoz](http://127.0.0.1:4173/?lang=sk&book=ferry) open temporary readers without accessing an existing browser draft. Choose **Editor** to return to the draft. Set `PORT` to choose another local port. Run `npm run build` for the static client in `dist/`. Serve the complete directory including the Lora and Figtree OFL notices. The web fonts are bundled locally. Offline reading uses system fonts.

## Godot and Windows

[Windows x64 player](https://github.com/Ivan-Beneda/ink-trail/releases/latest) · [Controls](PLAY.txt) · [Godot 4.7.2](https://godotengine.org/download/archive/4.7.2-stable/) · [Engine license](https://godotengine.org/license/)

![The Slovak story running in the Godot project](docs/godot-1.2.webp)

Open `Godot/project.godot` in Godot 4.7.2 or run the commands below from the repository root. The [command-line export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) uses matching Windows release templates and an existing dist-win directory.

```sh
godot --headless --path Godot --script test.gd
godot --headless --path Godot -- --check --sk --sample-test
godot --path Godot -- --route=2,1,1
godot --headless --path Godot -- --check --signal --pair-test
godot --path Godot -- --sk --signal --parallel --route=2,1
godot --headless --path Godot -- --check --story=/absolute/path/to/the-last-ferry.json --route=2,1,3
mkdir dist-win
godot --headless --path Godot --export-release "Windows Desktop" ../dist-win/InkTrail.exe
```

The 1.2.0 Windows ZIP includes the unsigned executable, pack, instructions and engine notices. The reader accepts a local JSON path after `-- --story=path/to/story.json`. To read two editions of a custom story, pass `--translation=path/to/other.json` after the source. Add `--parallel` to start with both texts visible or `--swap` to put the second one first. The English and Slovak stories are bundled. Press **N** to change books. Opening another book resets the reading session.

## Verification and references

### 1.2.0 · 28 December 2026

- The [edition tests](tests/edition.test.mjs) cover context matching, stale and fuzzy entries, atomic rejection, all eight endings in both languages and a 64-scene story with 513 translatable fields. All 24 Node tests and 13 browser tests passed in Edge, including direct links with no draft access, keyboard navigation across resize, touch, translation import and offline playback of downloaded HTML.
- Both languages were checked at widths from 288 to 1,920 CSS pixels. Automated axe checks at 288, 768 and 1,440 pixels reported zero violations across 24 view and language combinations. These checks do not replace testing with assistive technology or physical phones.
- The [external catalogue check](tools/check_catalogue.py) verified 182 entries using the four browser PO exports, Babel 2.19.0 and GNUTranslations. The editor accepted the independently rewrapped catalogues. Both source stories and both target translations also opened together in the Windows player.
- The unsigned x64 ZIP was extracted to a new folder. Every entry matched its source bytes. The extracted player completed 29 command-line checks and seven graphical runs using the Windows Godot 4.7.2 release template. These include all 16 language-specific ending routes, the earlier fourth ferry ending, invalid paths and incompatible pairs. The [Windows screenshot](docs/editions-1.2.webp) is from the extracted executable with two JSON files downloaded from the browser. The separate project was also rendered at 850 × 530 and 1,366 × 820. The native file picker and a physical keyboard were not manually tested.

### 1.1.0 · Earlier verification and design references

Tested on 18 December 2026 with Node 24, Edge and Godot 4.7.2. The [route tests](tests/routes.test.mjs) include an inventory-changing cycle and a graph reaching all 16,384 state combinations. The [browser tests](tests/browser.mjs) exercise edited and invalid files, touch and keyboard navigation, a 320 px viewport, the inventory-specific rehearsal and the actual HTML download. Set `CHANNEL=msedge` to use an installed Edge browser. The [mobile journal](docs/journal.webp) shows a Slovak run.

The [Godot tests](Godot/test.gd) cover all three endings in both languages, backtracking, invalid routes, text limits and bookmarks. The exported x64 archive was extracted and its contents compared with the build. Its unsigned executable ran headlessly through all six bundled routes, loaded the browser's edited JSON and rejected the locked path to the extra ending. The graphical capture comes from the Godot project running with OpenGL.

- [Choice of Games on automated testing](https://www.choiceofgames.com/make-your-own-games/testing-choicescript-games-automatically/) informed the separation of structural coverage and guided replays. [inkle’s runtime guide](https://github.com/inkle/ink/blob/master/Documentation/RunningYourInk.md) informed the distinction between story data, available choices and a play session. Ink Trail uses its own JSON format.
- [Godot keyboard navigation](https://docs.godotengine.org/en/stable/tutorials/ui/gui_navigation.html), [font setup](https://docs.godotengine.org/en/stable/tutorials/ui/gui_using_fonts.html) and [Windows export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_windows.html) guided focus, fallback fonts and packaging.
- [Xbox Accessibility Guideline 101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) informed adjustable text sizes and separation of prose from the illustrated background. No accessibility certification is implied.

## Scope

Up to 64 scenes, six choices per scene and eight different flags. A flag name starts with a lowercase ASCII letter and may include digits and underscores. Flags can be added but are not consumed. Each interface language has one local source draft. Translation drafts last only until reload. Keep JSON backups. The Windows application reads stories and does not edit them.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance. The new story, illustrations, localization workflow and verification are documented in the [edition guide](docs/translation.md).
