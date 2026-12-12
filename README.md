# Ink Trail

An editor for branching stories with a web reader and a separate Godot 4 player. The bilingual example, *The Last Ferry*, contains a loop, conditional routes and three endings.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=ink-trail&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=ink-trail) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![Branching dialogue authoring, validation and interactive playback](docs/preview.webp)

## Try it

1. Select **Read**. At the kiosk take the brass token. On board, the token opens one ending. Reach the boat via the lighthouse to see a different choice.
2. Switch back to the editor. Select a scene in the graph and edit its passage. **+ Scene** creates a new node and links it from the selected scene when there is room. Each choice can require a flag and grant a flag.
3. Save a JSON source file. Open it again in the editor or drag it onto the Windows player. Export HTML to read a standalone story offline.
4. Try requiring a flag no choice can grant. The analysis below the graph links to the affected scenes. Undo returns to the previous draft.

## How it works

The [story engine](src/story.ts) validates the graph and explores pairs of scene IDs and player inventories. A reverse traversal from reachable endings finds states from which no ending is possible, including cycles. This is separate from checking unreachable scenes and choices. Navigation history retains flags per step so returning to an earlier scene restores its inventory.

The [Godot runtime](Godot/story.gd) interprets the same JSON as data. [The player](Godot/reader.gd) draws the lighthouse, boat, birds, moving beam and sky procedurally. The reader uses ordinary text controls. The web exporter escapes script boundaries and displays imported prose as text.

## Run locally

Use Node.js 24 or newer. From the repository root run

```sh
npm ci
npm run check
npm test
npm start
```

Open [English](http://127.0.0.1:4173/) or [Slovak](http://127.0.0.1:4173/?lang=sk). Set `PORT` to choose another local port. Run `npm run build` for the static client in `dist/`.

## Godot and Windows

[Windows x64 player](https://github.com/Ivan-Beneda/ink-trail/releases/latest) · [Controls](PLAY.txt) · [Godot 4.7.2](https://godotengine.org/download/archive/4.7.2-stable/) · [Engine license](https://godotengine.org/license/)

![The Slovak story running in the Godot project](docs/godot.webp)

Open `Godot/project.godot` in Godot 4.7.2 or run the commands below from the repository root. The [command-line export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) uses matching Windows release templates and an existing dist-win directory.

```sh
godot --headless --path Godot --script test.gd
godot --headless --path Godot -- --check --sk --sample-test
godot --path Godot
mkdir dist-win
godot --headless --path Godot --export-release "Windows Desktop" ../dist-win/InkTrail.exe
```

The Windows ZIP includes the unsigned executable, pack, instructions and engine notices. The reader accepts a local JSON path after `-- --story=path/to/story.json`. The English and Slovak stories are bundled.

## Scope

Up to 64 scenes, six choices per scene and eight different flags. A flag name starts with a lowercase ASCII letter and may include digits and underscores. Flags can be added but are not consumed. Each language has a separate local draft. Keep JSON backups. The Windows application reads stories and does not edit them.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
