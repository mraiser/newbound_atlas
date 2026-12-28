# How Atlas works

Atlas is one library, `atlas`, with Rust commands (an FFI dylib crate) and two controls. The graph is a projection of the store: `atlas.index` scans each library's records and attachments into one rebuildable edge file per library under `runtime/atlas/`, and never writes to the store. `atlas.graph` joins those files with what is live (`atlas.runtime`), the known peers (`atlas.peers`) and what providers contribute, and the page computes the layout and gives it to `app.scenehost` as one hosted 3D object, `atlas.field`. Without WebGL the page shows the same graph as an outline. Atlas depends only on the core libraries: every call into `dev`, `peer` or a provider goes by name through `Command::lookup`.

## Parts

| Control | What it is |
|---|---|
| `atlas.atlas` | The page: map, lens bar, legend, camera buttons, **ARRANGE**, the ⋮ menu, and the **Details**, **History** and **Views** tabs. Holds every command |
| `atlas.field` | The map as one scene facet for `app.scenehost`: one `each` template per node kind, plus halos, labels and lines, bound to the host's state arrays. A tap calls `hostData.onPick(address)` |

The app bundle is `_APPS/atlas`, served at `/atlas/`.

### Commands

All have empty readers, so all are admin only.

| Command | Does |
|---|---|
| `index(lib)` | Rebuilds the edge file for `lib`, or every library for `""` or `*`. Also drops the cached provider answers |
| `graph(focus, depth, kinds)` | The instance graph, or the nodes within `depth` (1 to 6) links of `focus`. `kinds` `""` = every kind but asset, `all` = every kind |
| `node(addr)` | One node's card: the node, edges out and in, and a live `detail` (a command's params, return type and first 1,200 characters of source; a control's or library's full description) |
| `runtime()` | What is live: `config.properties`, active apps, `runtime/dev/repos.json`, `runtime/dev/plugins.json`, live timers, as nodes of kind `runtime` |
| `history(lib, since, limit)` | Every control's patch-journal entries, oldest first, through `dev.code.list_control_patches`. `limit` ≤ 0 = 500, at most 5,000 |
| `view(op, name, view)` | `list`, `load`, `save`, `delete` for saved views |
| `peers()` | One node per peer from `peer.peer.peers`, address `peer~<uuid>` |
| `peer_graph(uuid, focus, depth, kinds)` | Another peer's graph through `peer.service.exec(uuid, "atlas", "graph", …)`, every address prefixed `peer~<uuid>~` |
| `context_text(focus, stack, budget, audience)` | The context pack for one focus as Markdown text, for AI tools and people. See [Context packs](#context-packs) |
| `context(focus, stack, budget, audience)` | The same pack as JSON, for programs and screens |
| `test_context_budget()`, `test_context_stable()`, `test_context_secrets(canaries)`, `test_context_readers(groups)` | The context pack's checks. Each returns `{status, all_ok, checks}` |

### Nodes and links

Addresses: `lib`, `lib.ctl`, `lib.ctl.cmd`, `lib.ctl#facet`, `lib.ctl!timer`, `lib/asset-path`, `~` for this instance, `runtime~…`, `peer~<uuid>`, and provider addresses such as `claim~<hash>` and `plan~<item_id>`. No address contains `:`, because `app.scenehost` splits keys on it.

| Link | From the scan |
|---|---|
| `contains` | library > control > command, facet, timer, event; library > asset |
| `calls` | `a.b.c(`, `crate::a::b::c`, `lookup("a","b","c")` in command source and flow bodies; `send_<cmd>(` in a JS facet |
| `mounts` | `data-control` in HTML, `installControl` / `addControl` in JS, lib + ctl pairs in a scene facet |
| `uses` | `data-control` lookups in JS, `asset/<lib>/<path>` references |
| `plugs` | A plugin facet's target |
| `fires` | Timer or event > its command |

Call and mount targets are resolved against what this instance holds, so the scan never names something that doesn't exist. `atlas.runtime` adds `holds`, `runs`, `tracks`, `mounts` and `plugs`; `atlas.peers` adds `peers`; `peer_graph` adds `atlas` from the peer node to the peer's instance node.

### Providers

Any control can contribute nodes. Give it an `atlas` facet, JSON `{"cmd": "<command on that control>"}`. The command takes no input and returns `{nodes, edges}`. `atlas.graph` finds providers among the indexed control nodes, calls them by name, stamps each node with `by` = the provider's `lib.ctl`, never lets a provided node replace an existing one, and caches the answer for 15 s in `runtime/atlas/provided/<lib>.<ctl>.json`. The Agent overlay ships one: `agent.archivist.atlas_provide` (claim and plan nodes). Without it, the **Knowledge** and **Plans** lenses have nothing to light.

## Loading the map, step by step

1. The page calls `atlas.graph("", 0, "all")`.
2. For each library, `atlas.graph` stats the files listed in `runtime/atlas/<lib>.watch` (at most once per 2 s per library). If the fingerprint changed, it rebuilds that library's edge file first.
3. It adds runtime nodes, peer nodes and provider nodes, and drops edges whose ends this instance doesn't hold.
4. The page computes the layout: libraries on a ring around `~`, each library's controls on a ring, a control's commands, facets and timers on a disc above it (height by kind), assets below, runtime nodes over the center, peers on an outer ring.
5. The page probes for WebGL and installs `app.scenehost`. If there is no WebGL, the host reports `headless`, or the host isn't ready within 8 s, it shows the outline instead.
6. It restores `?view=<name>`, or else the last view. In 3D, it then selects `#focus=<address>` if the address has one.

A lens, a filter, an arrangement or the time scrubber never calls `atlas.graph` again. They only change what is drawn and lit. **Rebuild map** calls `atlas.index("")` and then reloads the graph.

## Lenses and arrangements

All are computed in the page from the loaded graph. Only three read more: **Changes** reads `atlas.history` (newest 2,000 entries in the window), **Recent** reads 15 days of `atlas.history` (newest 5,000), and **Compare apps** reads the two app lists.

- **Access** uses the readers the scan records on each command and library, the same rule `check_security` applies: anyone when both the library and the command name `anonymous`; a group when a group other than `admin` is on the command and on the library (or the library is open to `anonymous`); otherwise admins only.
- **Blast radius** walks incoming `mounts`, `calls`, `uses` and `source` links from the node. A control also stands for its own commands and facets.
- **House rules** has three fixed rules: core libraries (`app`, `dev`, `peer`, `security`, `flow`) never call `agent`, `kb` or `scratch`; everything has a description; only `app` and `security` are open to anyone.
- **Possibly unused** is every local command with no incoming `calls`, `mounts`, `fires`, `uses` or `plugs`, whose name doesn't start with `test_`, and that only admins can run.
- **Layers** gives each node with call links its longest chain of callers, capped at 5. **Weight** counts everything that relies on a command or timer through `calls`, `mounts`, `uses` and `fires` (up to 400). **Recent** buckets by last journal entry.

## Refining from the card

Each button is one call to a command that already exists and journals its own write. Atlas writes nothing itself: it calls, runs `atlas.index`, and reads the graph again.

| Button | Calls |
|---|---|
| **edit description** | `dev.code.set_library_meta`, `set_control_meta` or `set_command_meta` |
| **edit tags** | `dev.code.set_tags` (replaces; empty clears) |
| **Publish view** | `dev.code.read_control_scene` (of `atlas.field`), then `create_control`, `write_control_scene`, `set_control_meta` |
| **link to…** | `agent.archivist.remember` with a `rel` relation claim |
| **file work** | `agent.plan.add_item` |
| **what follows?** | `agent.archivist.connect` (one model call); offers to create `kb.notions` first if it is missing |
| **still true**, **correct** | `agent.archivist.adjudicate` |
| **re-verify** | `agent.archivist.reverify` with `limit: 1` (one model call) |
| **keep**, **forget** | `dev.code.read_control_facet` and `patch_control_facet` on the domain's `memory` facet |
| **Open in Development** | `app.read` of the library's `controls` record for the control id, then `/dev/index.html#/shelf/<lib>` or `#/bench/<lib>/<id>[/cmd/<name> or /facet/<name>]` in a new tab |

**link to…**, **file work** and **what follows?** appear on every library, control, command, facet, timer, event and asset card, whether or not the `agent` library is installed. The claim buttons appear only on claim nodes, which only the Agent provides.

## Context packs

`atlas.context_text` answers one question: what matters around this one thing? It takes an address (`focus`), walks the same graph the map draws, and returns a short Markdown text that fits a character budget. An AI tool reads it before it explains or changes that thing; a person can read the same text. No model is called, and the same inputs give the same text, byte for byte. `atlas.context` returns the same pack as JSON.

Inputs, all required:

- `focus`: one address (see [Nodes and links](#nodes-and-links)).
- `stack`: earlier focuses, newest first, comma-separated, at most 5. Their neighbors go in a last section, so they're the first thing cut.
- `budget`: characters of Markdown. 0 = 6,000 (about 1,500 tokens). Clamped to 800 to 60,000. The text never goes over it.
- `audience`: `technical` (addresses, and the first 1,200 characters of source for admins) or `plain` (names and words). It changes the wording, never the ranking.

Sections, in the order they're filled, with their soft share of the budget (a share a section doesn't use rolls forward):

| Section | Share | Holds |
|---|---|---|
| Card | 25% | What it is, who can run or see it, what it needs and returns. Never dropped |
| Actions | 15% | The focus, what it calls, then its control's or library's commands, only those the caller may run. 8 in full, then one line for the rest |
| Memory | 10% | Claims and plan items from providers (`agent.archivist` when the Agent is installed). Admins only |
| Related | 25% | Nodes up to 3 links away, best first, each with the path that links it |
| Docs | 10% | The top 2 sections of the library's `docs/*.md` that name the focus; a table row counts as one section |
| Changes | 5% | The newest 8 journal entries in 30 days for the focus and its 10 closest neighbors |
| History | rest | What was related to the earlier focuses in `stack` |

Ranking: each link has a pull, by kind and direction (`calls` out 1.0, `contains` in 0.9, `fires` 0.9, `calls` in 0.8, `mounts` 0.8, `contains` out 0.7, `uses` out 0.7, `uses` in 0.6, others 0.5). A path's score is the product of its pulls, times 0.6 per step after the first. When many nodes are reached the same way, each counts less (at most 4 at full weight), and 4 or more look-alikes become one group line ("29 commands also call flush"). A control edited in the last few days scores up to 1.5 times higher.

Safety:

- The walk only enters nodes the caller may see, by the same records core checks: library readers, command readers, control readers. A hidden focus answers like a missing one: `no node at '…'`.
- Every string is masked: secret-looking keys show `(set)`, long token-shaped runs show `(withheld)`, and `user:password@` leaves URLs.
- Over MCP the caller is the machine's owner, so the pack shows everything.
- It's read-only.

JSON fields (`atlas.context`): `status`, `focus`, `stack`, `audience`, `budget`, `used` (characters of `md`), `card`, `actions`, `notes`, `related`, `docs`, `changes`, `history`, `cut` (items left out, per section) and `md`. `md` holds exactly the listed items, in order. An item that only fit in its one-line form carries `short: true`.

## Data

| What | Where |
|---|---|
| Edge file per library | `runtime/atlas/<lib>.json`: `{v, lib, built, nodes, edges}` |
| What an edge file was built from | `runtime/atlas/<lib>.watch`: a fingerprint line, then the files |
| Provider cache | `runtime/atlas/provided/<lib>.<ctl>.json`, 15 s |
| Saved views index | `runtime` library, record `atlas_views`: `{views: [{name, id, time, lens, pins}], last}` |
| One saved view | `runtime` library, record `atlas_view_<FNV-1a 64 of the name>`: `{name, time, view}` |
| Browser switches | Local storage, see Settings |

A saved view holds what `me.viewState()` returns: lens, blast node, gaps, shown kinds and links, selection, search text, pins, scrubber position and window, camera and arrangement. Nothing about a peer's atlas is saved. Every file under `runtime/atlas/` can be deleted; Atlas builds it again.

## Over the network

- **open this peer's atlas** calls `atlas.peer_graph`, which runs `atlas.graph` on the peer with `peer.service.exec`, asking for `instance,library,control` only. The answer is read-only here, every address is prefixed `peer~<uuid>~`, and nodes or kinds containing `:` are refused.
- **Compare apps** reads `/app/apps` here and `/peer/remote/<uuid>/app/apps` on the peer: app ids, names and versions only.
- Nothing else leaves the device. The `agent.*` buttons call the local Agent, which uses the model it is configured with.

## Security

- Every `atlas` command has empty readers, and so does the library: admins only. A peer's atlas opens only when this device is an admin on that peer.
- `atlas.runtime` reads only named files and globals, never lists the runtime folder, and never returns a value whose key contains `pass`, `secret`, `token`, `key`, `auth`, `credential`, `cookie`, `private`, `salt`, `permalink`, `pwd` or `sessionid`, or a token-shaped value (32 or more unbroken key-like characters). It shows `(set)` and `masked: true` instead, strips `user:password@` from URLs, and never reads timer params or app runtime settings.
- `atlas.peers` never copies a peer's password or keys.
- `atlas.view` refuses a name over 64 characters or with control characters, and refuses to save a view named `list` (the outline's own `?view=list`).
- A published view is created through `dev.code.create_control`, so it is admin only until its readers change. Its scene has no tap affordances.

## Settings

Atlas has no server settings. These are saved in the browser's local storage:

| Key | Default | Changes |
|---|---|---|
| `atlas.details` | Off | **Show details**: addresses on cards and help lines in the legend |
| `atlas.motion` | On for desktop, off for phone, tablet and board, off when `prefers-reduced-motion` is set | **Motion** |
| `atlas.spin` | On | **Turn slowly** |
| `atlas.speed` | `4` (1 to 10) | **Speed**. 4 is about 2 minutes a turn |
| `atlas.ripple` | On | **Ripple** |
| `atlas.floor` | On | **Floor** |
| `atlas.fly` | On | **Go to it** |
| `atlas.room` | On | **Make room** |
| `atlas.tip.pull` | unset | Set after the drag tip has been shown once |

The address also takes: `?view=<name>` (open a saved view), `?view=list` (start in the outline), `?device=phone|pi|radxa|board|desktop` (another device's Motion default), `?fps` (a frame meter), `#focus=<address>` (select a node).

## Limits and edge cases

| What | Value |
|---|---|
| Freshness check per library | Once per 2 s |
| Provider cache | 15 s |
| Description on a node | First 400 characters; the card reads the full text live |
| Assets indexed per library | 3,000 |
| `graph` / `peer_graph` depth | 1 to 6 |
| Peer answer | 30 s, at most 60,000 nodes |
| Saved view | 400,000 bytes, 200 views, names 1 to 64 characters |
| `history` | 500 by default, at most 5,000 |
| **Light up what was edited** | Newest 2,000 entries |
| Search results | 50 |
| Rows per link kind on a card | 60 |
| 3D start | 8 s, then the outline |
| Possible paths | 1 to 4 steps, 60 links per step, 40 nodes carried to the next step |

- In a process with no peer service (the MCP child, `newbound exec`), every peer reads as not connected and `peer_graph` always answers `err`. The runtime globals describe that process, not the HTTP instance.
- **Possible paths** come from the code. Nothing records what really runs.
- When the outline starts because WebGL is missing, `#focus=` on page load is not applied. Only a later `hashchange` selects the node.
- **edit tags** on a command opens with an empty box (the edge file doesn't carry a command's tags), and saving replaces the existing tags.
- The page's own text says "⋯ menu" in five places; the button draws ⋮.
- The page refers to `.atlas-view-pick`, which isn't in the HTML.

## Feature checks

Setup for every check unless it says otherwise: a Newbound instance, A, with Atlas, signed in as admin, in a browser with WebGL. For the peer checks: a second instance, B, connected to A, with Atlas, where A is an admin. The context pack has automated checks (the `test_context_*` commands); the map doesn't yet.

| ID | Steps | Expected | Test |
|---|---|---|---|
| `ATLAS-01` | Open Atlas | `~` in the middle, libraries on a ring, controls on rings, their parts above | *none* |
| `ATLAS-02` | Open **LEGEND**; click the **Command** row | Each kind with its shape and count; commands disappear, then come back on a second click | *none* |
| `ATLAS-03` | Under **LINES** turn on **Calls** | Calls lines are drawn; **Contains** has no switch | *none* |
| `ATLAS-04` | Click a command; press Esc; press Esc again | Camera follows it and the rest fades; back to the previous view; whole map | *none* |
| `ATLAS-05` | Press each camera button, then F and V with a selection | Each moves the camera as labeled | *none* |
| `ATLAS-06` | Press /, type `peer exec`; press Enter | Matches list, `peer.service.exec` first; Enter selects it | *none* |
| `ATLAS-07` | Select a command with callers; drag its shape | Note says how many follow; they follow; they move back on release | *none* |
| `ATLAS-08` | Motion on: open Atlas; then **Replay the opening** | The map grows out of `~` both times | *none* |
| `ATLAS-09` | Select a command | Card shows kind, name, description, **WHO CAN RUN IT**, parameters, links and source | *none* |
| `ATLAS-10` | **Open in Development** on a library, then a command | New tab at `#/shelf/<lib>`, then `#/bench/<lib>/<id>/cmd/<name>` | *none* |
| `ATLAS-11` | **edit description** on a control, save | "Description saved."; the map reloads; Development shows the new text | *none* |
| `ATLAS-12` | **pin** a control at 0, 5, 0; then **unpin** | It moves there with its parts; then back | *none* |
| `ATLAS-13` | Turn on **Show details**; reload | Addresses and legend help show, still on after reload | *none* |
| `ATLAS-14` | Choose **Live** | Runtime nodes lit; a secret-looking key reads "(set)" | *none* |
| `ATLAS-15` | With nothing selected choose **Blast radius**; then select a command and choose it | The "needs a node" note; then callers lit, origin red | *none* |
| `ATLAS-16` | **Possible paths** on a command; switch to **◂ What calls it**; choose 1 step | Beads move outward; then inward; fewer nodes lit | *none* |
| `ATLAS-17` | More → **Access** | Red, full color and gray as the hint says; **Details** lists the groups | *none* |
| `ATLAS-18` | Edit something in Development; More → **Changes**; **Last day** | It is lit and listed with "min ago" | *none* |
| `ATLAS-19` | More → **House rules**; click each rule | Counts or OK per rule; what breaks the chosen rule is red | *none* |
| `ATLAS-20` | More → **Possibly unused**, then **Gaps** | Uncalled admin-only commands lit; then nodes with no description red | *none* |
| `ATLAS-21` | With the Agent overlay, choose **Knowledge**; without it | Claims lit on their code; nothing lit | *none* |
| `ATLAS-22` | **ARRANGE** → each choice | Shapes move into floors or rings; **Details** lists each ring | *none* |
| `ATLAS-23` | Turn **Floor** off and on | Sheet hides and shows; note names the deepest dents | *none* |
| `ATLAS-24` | Open with `?device=phone`; set the system to reduce motion | **Motion** off with the reason; then off and disabled | *none* |
| `ATLAS-25` | Turn **Make room** off, select a busy command, turn it on | Neighbors spread above and below only when on | *none* |
| `ATLAS-26` | **History** → **Light up what was edited**; drag; **Play** | Edits light up; the label names each edit; Play steps to the end | *none* |
| `ATLAS-27` | **Views** → **Your apps** → **Next** to the end | Each stop selected with its caption; **Finish** ends it | *none* |
| `ATLAS-28` | Save a view `t1`; change the lens; reload; delete `t1` with ✕ twice | Reload shows `t1`; it leaves the list after the second click | *none* |
| `ATLAS-29` | **Publish view** into an existing library as `snap` | "Published as …"; `lib.snap` exists with a scene and no taps | *none* |
| `ATLAS-30` | Disconnect B; select its shape | Gray shape; card says not connected with the facts | *none* |
| `ATLAS-31` | **open this peer's atlas** on B; then **close its atlas** | B's libraries and controls appear small beyond B; then they are gone | *none* |
| `ATLAS-32` | Give B a newer app version; **Compare apps** on B | "Newer on B" lists it with both versions | *none* |
| `ATLAS-33` | Open `/atlas/index.html?view=list` | The outline, with "Outline view." | *none* |
| `ATLAS-34` | Open `/atlas/index.html#focus=peer.service.exec` | That command is selected | *none* |
| `ATLAS-35` | Add a command in Development; wait 2 s; reload Atlas | It is on the map without **Rebuild map** | *none* |
| `ATLAS-36` | Build the pack for every node at budgets 800, 2,000 and 6,000, both audiences, with and without a 5-deep stack | Never over budget; `context`'s `md` and its items agree | `test_context_budget` |
| `ATLAS-37` | Build every pack twice from two separate loads of the graph | Byte-identical | `test_context_stable` |
| `ATLAS-38` | Plant secret values; call every pack at 60,000 | None of them appears; masking checks pass | `test_context_secrets` |
| `ATLAS-39` | Call every pack as a user in the given groups | Nothing they can't see is named; hidden focuses answer "no node" | `test_context_readers` |
| `ATLAS-40` | Ask an MCP client to list tools | `atlas-atlas-context_text` is listed with its when-to-call description | *none* |
