# Atlas

Atlas draws the code on this device as a 3D map: its libraries, pages and commands, the links between them, and the other devices it knows.

## What it's for

Every Newbound app is made of libraries, controls (pages, or parts of a page) and commands (code that runs). Atlas puts all of them on one map, so you can see what depends on what before you change it. Click a command and you see who calls it, who can run it, what it could run next and when it was last edited. Then open it in Development with one click.

Atlas only reads. It never changes your code unless you press a button on a card that says it does, such as **edit description**.

## Before you start

- You need to be signed in as an admin. Every Atlas command is for admins only.
- The 3D map needs a browser with WebGL. Without it, Atlas shows the same map as a list.
- **Open in Development**, **edit description**, **edit tags** and **Publish view** use the **Development** app.
- The **Knowledge** and **Plans** lenses, and some buttons on the cards, need the Agent app. Atlas works fully without it.
- To see another device's map, that device needs Atlas too, and this device has to be an admin on it.

To install Atlas, open the **Development** app, press **⎇ git** at the top, then **⇩ import from git**, and import `https://github.com/mraiser/newbound_atlas`. Atlas has Rust commands, so restart Newbound once if Development asks you to. You can also install it from a peer (another device your Newbound is connected to) with **Available** in the Applications app.

## How to use it

### Read the map

1. Open **Atlas**. The map grows from the green ball in the middle, which is this device.
2. Look at the ring of libraries around it. Each library has its controls on a ring of their own, with their commands, facets (a control's HTML, CSS, JS or 3D part) and timers stacked above them. The peers this device knows stand on an outer ring.
3. Drag to turn the map. Scroll to zoom.
4. Open **LEGEND** at the left to see which shape and color means what, and how many of each there are.

**Show as a list** in the ⋮ menu at the top right shows the same map as an outline. Click a name in it to see its details.

### Look at one thing

1. Click a shape, or press **/** and type its name. Every word you type has to match its name, its address or its description.
2. The camera moves to it and follows it. What isn't linked to it fades.
3. **Details** on the right shows what it is, its description, who can run it, what it links to and what links to it. For a command, it also shows its parameters and the first lines of its code.
4. Press Esc, or click empty space, to return to the view you had. Press Esc again to see the whole map.

The buttons at the right edge of the map do the same with the mouse: **Zoom in**, **Zoom out**, **Zoom to selected** (F), **Whole map** (Esc) and **Side view** (V).

### Open it in Development

1. Click the shape.
2. Press **Open in Development** on its card.

Development opens in a new tab. A library opens on its library page. A control, command, facet or timer opens the workbench (the editor) of its control, with the command or facet open.

### Change the lens

The lens bar at the top changes what is lit, without loading anything again.

- **Structure** is the normal map.
- **Live** shows what is running on this device now: settings, active apps, repositories, plugins and timers. Values that look secret read "(set)".
- **Blast radius** needs a selected shape. It lights everything that calls, mounts or uses it, then everything that calls, mounts or uses those, and so on. Red is where the change starts.
- **More** has five more lenses: **Access** (who can run each command), **Changes** (what was edited lately), **House rules** (code that breaks a rule), **Possibly unused** (commands nothing on this device calls) and **Gaps** (what has no description yet).

For the lenses under **More**, **Details** lists what the lens found while nothing is selected.

**Knowledge** and **Plans** show the claims the Agent remembers about the code and the items on its plan board. Without the Agent app they show nothing.

### See what could run next

1. Click a command, control, facet or timer.
2. Press **Possible paths**.
3. Bright beads move along the links. Choose **What it calls ▸** or **◂ What calls it**, and how many **STEPS** (1 to 4).

The paths are read from the code. They show what could run, not what is running.

### Arrange the map another way

Press **ARRANGE** at the bottom right and choose:

- **Map**: the normal layout.
- **Layers**: floors by depth in the call chain. The top floor is what nothing calls.
- **Weight**: rings by how many things rely on it. The most relied on sit closest to the middle.
- **Who can reach it**: rings from admins only (inside) to anyone, even signed out (outside).
- **Recent**: rings by last edit, from today to not lately.

Each library keeps its own slice of every ring. With nothing selected, **Details** lists what is in each ring.

### Replay the edits

1. Open the **History** tab.
2. Turn on **Light up what was edited**.
3. Drag the slider. What was edited in the **Window** before the handle stays lit, and the line under the slider names the edit.
4. Press **Play** to show the edits one after another.

### Save a view

1. Prepare the map the way you want it: lens, shown kinds, selection, search and pins.
2. Open the **Views** tab, type a name under **Save what is on screen** and press **Save**.

The view is saved on this device. Click it in the list to open it again. To delete it, click ✕ twice. When you open Atlas, it shows the last view you saved or opened.

**Tours** on the same tab show parts of the map one stop at a time, with a short text and **Back** and **Next**.

### Look at another device's map

1. Click a peer on the outer ring. Its card shows whether it is connected, how, and when it was last in contact.
2. Press **open this peer's atlas**.

Atlas asks the peer for its libraries and controls and draws them small, beyond the peer's shape. Nothing is saved. Click one of its shapes and press **load what is around this** to add its neighbors. **close its atlas** removes it from the map.

**Compare apps** on a connected peer's card lists the apps that are newer, older or missing on either device.

### Change the motion and the floor

Open the ⋮ menu at the top right.

- **Floor** draws a faint sheet under the map. It dents under what many things rely on.
- With **Motion** on, the map turns slowly, the floor moves in waves and the shapes glide into place. Motion starts on for desktops and laptops, and off for phones, tablets and small boards such as a Raspberry Pi, or when your system asks for less motion.
- **Go to it** and **Make room** decide what happens when you click a shape.

Your browser remembers these switches.

## Features

The map

- `ATLAS-01` The map shows this device in the middle, its libraries on a ring, each library's controls on a ring of their own, and their commands, facets and timers above them.
- `ATLAS-02` Each kind of thing has its own color and shape. **LEGEND** lists them with a count, and clicking a row with an eye shows or hides that kind.
- `ATLAS-03` Under **LINES** in the legend, **Calls**, **Mounts**, **Uses**, **Knowledge**, **Plans** and **Live** lines can be turned on. **Contains** lines are always drawn.
- `ATLAS-04` Clicking a shape selects it. With **Go to it** on, the camera moves to it and follows it. Esc or a click on empty space returns to the view you had.
- `ATLAS-05` **Zoom in**, **Zoom out**, **Zoom to selected** (F), **Whole map** (Esc) and **Side view** (V) move the camera.
- `ATLAS-06` **Search the map** (or /) lists up to 50 matches. Enter opens the first one.
- `ATLAS-07` Dragging the selected shape pulls it, and what depends on it follows. When you release the mouse button, everything returns to its place.
- `ATLAS-08` With **Motion** on, the map grows out of this device when Atlas opens. **Replay the opening** does it again.

Details

- `ATLAS-09` The card shows the kind, name, description and facts, links out and in, and for a command its parameters, **WHO CAN RUN IT** and the first lines of its code.
- `ATLAS-10` **Open in Development** opens a library, control, command, facet or timer in Development, in a new tab.
- `ATLAS-11` **edit description** and **edit tags** on a library, control or command save the change through Development, and the map is rebuilt.
- `ATLAS-12` **pin** keeps a shape at the position you type, and what it contains moves with it. **unpin** lets the layout place it again.
- `ATLAS-13` **Show details** adds each thing's address and the help lines in the legend. Your browser remembers it.

Lenses

- `ATLAS-14` **Live** lights what is running on this device now. Values that look secret read "(set)".
- `ATLAS-15` **Blast radius** lights everything that calls, mounts or uses the selected shape, and what calls, mounts or uses those. Without a selection, Atlas asks you to select one first.
- `ATLAS-16` **Possible paths** sends beads along the calls, mounts and uses, and from timers and events to their commands, 1 to 4 **STEPS** in either direction.
- `ATLAS-17` **Access** shows anyone (red), a group (full color) and admins only (gray), and **Details** lists them.
- `ATLAS-18` **Changes** lights what was edited in the **Last day**, **7 days** or **30 days**.
- `ATLAS-19` **House rules** checks three rules each time the map loads. Clicking a rule in **Details** lights what breaks it.
- `ATLAS-20` **Possibly unused** lights commands that nothing on this device calls. **Gaps** lights what has no description.
- `ATLAS-21` **Knowledge** and **Plans** show the Agent's claims and plan items on the code they are about, when the Agent app is installed.

Arrange, floor and motion

- `ATLAS-22` **ARRANGE** arranges the map as **Map**, **Layers**, **Weight**, **Who can reach it** or **Recent**, and **Details** lists what is in each ring.
- `ATLAS-23` **Floor** dents under what many things rely on. Turning it on shows a note that names the deepest dents.
- `ATLAS-24` **Motion** starts on for desktops and laptops and off for phones, tablets and small boards, and stays off when the system asks for less motion. **Turn slowly**, **Speed** and **Ripple** work only with Motion on.
- `ATLAS-25` **Make room** spreads what calls the selected shape above it and what it calls below it.

History and views

- `ATLAS-26` **Light up what was edited** replays the edit history with a slider, a **Window** and **Play**.
- `ATLAS-27` **Tours** has up to three tours. A tour appears only when this device has at least two of its stops.
- `ATLAS-28` **Save** keeps the view on this device under a name. Clicking a saved view opens it, ✕ twice deletes it, and opening Atlas shows the last view.
- `ATLAS-29` **Publish view** writes a fixed 3D copy of the map on screen as a new control in a library you choose.

Peers

- `ATLAS-30` Each peer is a shape on the outer ring, gray when not connected. Its card lists the connection facts.
- `ATLAS-31` **open this peer's atlas** draws the peer's libraries and controls small, beyond its shape. **close its atlas** removes them.
- `ATLAS-32` **Compare apps** lists the apps that are newer, older or only on one of the two devices. It works only while the peer is connected.

Everywhere else

- `ATLAS-33` Without WebGL, or after **Show as a list**, Atlas shows the map as an outline: libraries, controls, their parts and the peers.
- `ATLAS-34` The address `/atlas/index.html#focus=<address>` opens Atlas with that thing selected.
- `ATLAS-35` **Rebuild map** reads every library again. Atlas also rebuilds a library by itself when its files change.

## Your data

- Atlas reads your code and changes nothing in it, unless you press a button such as **edit description** or **Publish view**. Those go through Development and are recorded in its edit history.
- The map itself is a set of files in `runtime/atlas/` in the Newbound folder. Atlas builds them again when they are missing.
- Saved views stay on this device, in the `runtime` library.
- The switches in the ⋮ menu and **Show details** are saved in this browser.
- Only two things leave this device: **open this peer's atlas** asks that peer for its map, and **Compare apps** asks it for its list of apps. Nothing of yours is sent.
- The Agent buttons on a card go through the Agent app. If the Agent uses an online AI model, **what follows?** and **re-verify** send text to it.
- **Live** hides any setting whose name looks secret (a password, key or token, for example) and shows "(set)" instead.

## What it doesn't do yet

- The paths are read from the code, not recorded while it runs. Atlas can't show what really ran.
- **Possibly unused** is only a hint. Other devices, tests, AI tools and web pages can still call those commands.
- On the cards of libraries, controls, commands, facets, timers and assets, **link to…**, **file work** and **what follows?** appear even when the Agent app isn't installed. Without the Agent they fail with an error.
- **what follows?** and **re-verify** make a call to the AI model the Agent uses.
- A peer's map is read only. You can't change anything on it from here, and it is never part of a saved view.
- When Atlas shows the outline because there is no WebGL, a `#focus=` address doesn't select anything.
- **edit tags** on a command starts with an empty box, because the map doesn't know a command's tags. Saving replaces the tags it had.
- A published view is a fixed copy. It doesn't change when your code changes.

## If something goes wrong

| What you see | What to do |
|---|---|
| "No WebGL here - showing the outline instead of the 3D map." | This browser can't draw 3D here. Try another browser, or use the outline: it has the same information. |
| "The 3D map did not start - showing the outline." | Reload the page. If it happens again, use the outline. |
| "The map could not be loaded: …" | Check that you are signed in as an admin, then reload the page. |
| Something you just changed isn't on the map | Open the ⋮ menu and press **Rebuild map**. |
| "This map was built before Atlas read access" | Press **Rebuild map** in the ⋮ menu once. |
| "Blast radius needs a node: pick one first, then choose the lens." | Click a shape, then choose **Blast radius**. |
| **Knowledge** or **Plans** is empty | These lenses need the Agent app. |
| "Not loaded: …" on a peer's card | The peer is offline, doesn't have Atlas, or doesn't let this device run its Atlas commands. |
| "… did not answer" under **Compare apps** | The peer is offline, or doesn't let this device list its apps. |
| "Development could not find …" | The control may have been deleted or renamed. Press **Rebuild map**, then try again. |
| **Motion** can't be turned on | Your system asks for less motion. Change that setting in your operating system. |
