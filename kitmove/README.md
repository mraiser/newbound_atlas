# Atlas in the kit-move suite

Atlas moves onto Newbound's shared UI kit in wave 3. Newbound's kit-move
suite (`tools/kitmove/` in mraiser/newbound) proves that the move loses
nothing. Newbound's repo never names this library, so the app's part of the
suite lives here:

- `kitmove.json`: the app's config: the root control (`atlas.atlas`) and the
  hosted 3D control it mounts (`atlas.field`), the docs, the library and its
  crate, and the two commands the contract step may call (`graph` and
  `peers`, which only read).
- `atlas.mjs`: the browser tasks. They click through the real page in
  headless Chrome (WebGL through SwiftShader), on disposable sandboxes. A
  task picks a shape the way a person can without aiming at the canvas:
  through Search the map, or the address `#focus=<address>`. What the map
  shows is read back from Atlas's own api (`viewState`, `lensState`,
  `wavesState`, `arrangeState`, `scrubState`), which the move doesn't change.
- `ledgers/`: what the page does today, taken from `origin/master` 5126f7a
  (with Newbound's master 00b4175f) before any work on the move.
  - `atlas.json`: features (from `docs/guide.md`), code review, contracts.
  - `atlas.scan.json`: the code scan.
  - `atlas.md`: the readable view.
  - `atlas.baseline.json`: calls and screens.

## Run it

From a Newbound checkout with a release build:

1. Build the `atlas` dylib with the same flowlang as the host. Its crate is
   written by Newbound's builder (`newbound rebuild` in a checkout that has
   the library linked makes `<checkout>/atlas/`); copy that folder to `atlas/`
   in this repo (it stays untracked) and build it there:

   ```bash
   (cd <this repo>/atlas && cargo build --release --features=serde_support)
   ```

2. Run the suite:

   ```bash
   KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py run atlas
   KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py check atlas --before origin/master --app-before origin/master
   ```

`check` compares the app's `origin/master` (before) with this checkout
(after). Use `--app-before` and `--app-after` to pick other refs or folders.

## Not covered by the tasks

- **Knowledge and Plans** (ATLAS-21) and the card's Agent gestures
  (ATLAS-L02): the sandboxes run without the Agent overlay (Newbound works
  without AI). By hand on a device with the Agent app.
- **Dragging a shape** (ATLAS-07): pulling a picked shape on the canvas.
  By hand.
