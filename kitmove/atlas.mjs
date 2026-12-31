// Atlas: what a person does on the page, as tasks Newbound's kit-move suite
// (mraiser/newbound tools/kitmove) clicks through. Each task names the ledger
// features it proves (ledgers/atlas.json, from docs/guide.md). Tasks find
// things by role and visible name, never by class, so they run unchanged
// before and after the move onto the kit; where the two pages differ (a
// checkbox became a switch, the ⋮ menu became ⚙ Atlas settings, the legend
// became the layers list), a task accepts both.
//
// The map is WebGL (SwiftShader in the suite's Chrome). A task picks a shape
// the way a person can without aiming at the canvas: through Search the map,
// or the address #focus=<address>. What the map shows (the lens, the kinds
// and lines drawn, the camera, the selection) is read back from Atlas's own
// api (me.viewState(), me.lensState(), me.wavesState(), me.arrangeState(),
// me.scrubState()), which the move doesn't change.
//
// Run from a Newbound checkout:
//   KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py run atlas

import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const core = process.env.KITMOVE_CORE_APPS;
const { themeGroups, themeTasks } = await import(pathToFileURL(join(core, 'themes.mjs')).href);

const CORE = ['app', 'dev', 'security'];
const P = { apps: CORE, peer: true };

export const groups = {
  main: { A: P },
  settings: { A: P },
  views: { A: P },
  publish: { A: P },
  edit: { A: P },
  narrow: { A: P },
  keys: { A: P },
  // two devices, each an admin on the other (sandbox.pair), both with Atlas
  peers: { A: P, B: P, pair: [['A', 'B']] },
  ...themeGroups,
};

const PAGE = '/atlas/index.html';
const text = (t) => t.eval('document.body.innerText');
// Atlas's own api: the element its control was mounted in carries it
const API = `(()=>{for(const e of document.querySelectorAll('[id]')) if(e.api&&e.api.viewState) return e.api; return null;})()`;
const api = (t, expr) => t.eval(`(()=>{const a=${API}; if(!a) return null; try { return (${expr}); } catch(e) { return 'error: '+e.message; }})()`);

// ---------------------------------------------------------------- helpers
// The page with the map loaded: the graph read, and the 3D map up (or its outline).
async function home(t, opts = {}) {
  const { hash = '', query = '', ...o } = opts;
  await t.open(PAGE + query + hash, { settle: 2500, ...o });
  if (await t.has('button', 'Not now')) await t.click('button', 'Not now');
  await t.until(async () => api(t, `a.graph && a.graph.nodes && a.graph.nodes.length > 20`), 'the map to load', 60000);
  if (!opts.list) await t.until(async () => api(t, `!!(a.host && a.host.stage) || !!document.querySelector('[role=tree], details')`), 'the 3D map (or its outline) to start', 60000);
  await t.sleep(800);
}
// ⚙ Atlas settings (after) or the ⋮ menu (before)
async function openSettings(t) {
  if (await t.has('button', 'Settings')) {
    if (!(await t.has('heading', /^Atlas settings$/))) await t.click('button', 'Settings', { settle: 700 });
  } else if (!(await t.has('checkbox', 'Floor'))) {
    await t.click('button', 'More', { settle: 700 });   // the header's ⋮ is the first "More" on the page
  }
}
async function closeSettings(t) {
  if (await t.has('button', 'Close Atlas settings')) await t.click('button', 'Close Atlas settings');
  else if (await t.has('checkbox', 'Floor')) await t.press('Escape');
}
// a switch (after) or a checkbox (before)
async function flip(t, name) {
  if (await t.has('switch', name)) await t.click('switch', name);
  else await t.click('checkbox', name);
  await t.sleep(400);
}
async function isOn(t, name) {
  const s = (await t.has('switch', name)) ? await t.state('switch', name) : await t.state('checkbox', name);
  return !!s.checked;
}
// Search the map: the field (on a phone, behind its button first)
async function searchFor(t, words) {
  if (!(await t.has('textbox', 'Search the map'))) await t.click('button', /^Search( the map)?$/);
  await t.fill('textbox', 'Search the map', words);
  await t.find('option', /./);
}
// pick a thing by its address, through the search
async function pick(t, addr) {
  await searchFor(t, addr);
  await t.press('Enter');
  await t.until(async () => (await api(t, 'a.viewState().selection')) === addr, 'the selection to be ' + addr, 15000);
  await t.sleep(800);
}
// the panel's tabs: open it first when it's hidden (after)
async function tab(t, name) {
  if (await t.has('button', 'Close Atlas settings')) await t.click('button', 'Close Atlas settings');
  if (!(await t.has('tab', name)) && (await t.has('button', /^(Open the panel|Panel)$/))) await t.click('button', /^(Open the panel|Panel)$/);
  await t.click('tab', name, { settle: 700 });
}
// the Lens bar's More (before, the header's ⋮ is also named More)
async function lensMore(t) {
  await t.eval(`(()=>{const g=[...document.querySelectorAll('[role=group]')].find(e=>/Lens/i.test(e.getAttribute('aria-label')||'')); const b=[...g.querySelectorAll('button')].find(b=>/More|Access|Changes|House rules|Possibly unused|Gaps/.test(b.textContent)); b.click();})()`);
  await t.find('menuitemradio', /./);
}
const lensNow = (t) => api(t, 'a.lensState().lens');
const sel = (t) => api(t, 'a.viewState().selection');
const cam = (t) => api(t, 'JSON.stringify(a.host.stage.getPose())');

// The page's state on an older Newbound: its own message, or the map itself.
function pageState(t) {
  return async () => {
    const s = await text(t);
    if (/needs a newer Newbound/.test(s)) return 'message';
    if (/Structure/.test(s) && (await api(t, 'a.graph && a.graph.nodes.length > 20'))) return 'page';
    return null;
  };
}
// the outline: a library's row (a summary) is on screen
const outlineShown = (t) => async () => t.eval(`[...document.querySelectorAll('summary')].some(s=>/^\\s*security(?![a-z_])/.test(s.textContent)&&s.getClientRects().length)`);
const onKit = (t) => t.eval(`!!document.querySelector('.nb-hdr')`);

// ---------------------------------------------------------------- tasks
export const tasks = [
  {
    id: 'map', group: 'main', features: ['ATLAS-01', 'ATLAS-02'],
    title: 'The map: this device in the middle, the kinds with their counts, the lenses and the camera',
    run: async (t) => {
      await home(t);
      const s = await text(t);
      for (const re of [/Library\s*\d+/, /Control\s*\d+/, /Command\s*\d+/, /Facet\s*\d+/]) t.expect(re.test(s), 'no row ' + re);
      for (const b of ['Structure', 'Knowledge', 'Plans', 'Live', 'Blast radius', 'Zoom in', 'Zoom out', 'Whole map']) await t.find('button', b);
      t.expect(await t.eval(`!!document.querySelector('canvas')`), 'no canvas: the 3D map did not start');
      const n = await api(t, `a.graph.nodes.filter(n=>n.k==='library').length`);
      t.expect(n >= 4, 'only ' + n + ' libraries on the map');
      t.expect(/Pick anything on the map/.test(s), 'Details does not say what to do');
      await t.shot('map');
    },
  },
  {
    id: 'kinds', group: 'main', features: ['ATLAS-02', 'ATLAS-03'],
    title: 'A kind\'s row hides and shows it; Lines turns Calls on and off',
    run: async (t) => {
      await home(t);
      t.expect(await api(t, 'a.viewState().kindsOn.command') === true, 'commands start hidden');
      await t.click('button', /^Command\s*\d+/);
      await t.until(async () => (await api(t, 'a.viewState().kindsOn.command')) === false, 'commands to hide');
      await t.click('button', /^Command\s*\d+/);
      await t.until(async () => (await api(t, 'a.viewState().kindsOn.command')) === true, 'commands to show again');
      await t.click('button', /^LINES$/i);
      await t.click('button', /^Calls\b/);
      await t.until(async () => (await api(t, 'a.viewState().edgesOn.calls')) === true, 'calls lines to show');
      await t.shot('lines');
      await t.click('button', /^Calls\b/);
      await t.until(async () => (await api(t, 'a.viewState().edgesOn.calls')) === false, 'calls lines to hide');
    },
  },
  {
    id: 'layers-fold', group: 'main', features: ['ATLAS-02'],
    title: 'The legend (layers list) folds away and comes back',
    run: async (t) => {
      await home(t);
      const FOLD = /^(LEGEND|Layers|Hide layers)$/i;
      await t.click('button', FOLD);
      await t.until(async () => !(await t.has('button', /^Command\s*\d+/)), 'the rows to fold away');
      await t.shot('folded');
      await t.click('button', /^(LEGEND|Layers|Show layers)$/i);
      await t.find('button', /^Command\s*\d+/);
    },
  },
  {
    id: 'search', group: 'main', features: ['ATLAS-06', 'ATLAS-09', 'ATLAS-04'],
    title: 'Search the map lists matches; Enter picks the first; its card has the kind, name, who can run it and its code',
    run: async (t) => {
      await home(t);
      await searchFor(t, 'security.security.users');
      await t.shot('results', { keepFocus: true });
      await t.press('Enter');
      await t.until(async () => (await sel(t)) === 'security.security.users', 'the command to be picked');
      await t.until(async () => /Who can run it/i.test(await text(t)), 'the card to fill in', 15000);
      const s = await text(t);
      t.expect(/\busers\b/.test(s), 'the card lacks the name');
      t.expect(/Command/.test(s), 'the card lacks the kind');
      t.expect(/(Admins only|Signed-in users in|Anyone)/.test(s), 'the card lacks who can run it');
      await t.find('button', 'Zoom to');
      await t.find('button', 'Possible paths');
      await t.find('button', 'Open in Development');
      await t.shot('card');
      // Escape gives the selection back
      await t.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
      await t.press('Escape');
      await t.until(async () => (await sel(t)) === null, 'Escape to drop the selection');
    },
  },
  {
    id: 'no-match', group: 'main', features: ['ATLAS-06'],
    title: 'A search that matches nothing says so',
    run: async (t) => {
      await home(t);
      if (!(await t.has('textbox', 'Search the map'))) await t.click('button', /^Search( the map)?$/);
      await t.fill('textbox', 'Search the map', 'zzqx nothing here');
      await t.see('Nothing matches.');
    },
  },
  {
    id: 'camera', group: 'main', features: ['ATLAS-05', 'ATLAS-04'],
    title: 'Zoom in, Zoom out, Zoom to selected (off with nothing picked), Whole map, Side view',
    run: async (t) => {
      await home(t);
      t.expect((await t.state('button', 'Zoom to selected')).disabled, 'Zoom to selected works with nothing picked');
      let c0 = await cam(t);
      await t.click('button', 'Zoom in', { settle: 1200 });
      t.expect((await cam(t)) !== c0, 'Zoom in did not move the camera');
      c0 = await cam(t);
      await t.click('button', 'Zoom out', { settle: 1200 });
      t.expect((await cam(t)) !== c0, 'Zoom out did not move the camera');
      await pick(t, 'app.app');
      t.expect(!(await t.state('button', 'Zoom to selected')).disabled, 'Zoom to selected is off with something picked');
      await t.click('button', 'Whole map', { settle: 1500 });
      c0 = await cam(t);
      await t.click('button', 'Zoom to selected', { settle: 2000 });
      t.expect((await cam(t)) !== c0, 'Zoom to selected did not move the camera');
      await t.click('button', /^Side view/, { settle: 2500 });
      t.expect((await api(t, 'a.wavesState().side')) === true, 'Side view did not turn on');
      await t.shot('side-view');
      await t.click('button', /^(Side view|Back from side view)/, { settle: 2500 });
      t.expect((await api(t, 'a.wavesState().side')) === false, 'Side view did not turn off');
    },
  },
  {
    id: 'lenses', group: 'main', features: ['ATLAS-14', 'ATLAS-15', 'ATLAS-17', 'ATLAS-18', 'ATLAS-19', 'ATLAS-20'],
    title: 'The lenses: Live, Blast radius (asks for a pick first), Access, Changes, House rules, Possibly unused, Gaps',
    run: async (t) => {
      await home(t);
      await t.click('button', 'Live', { settle: 1200 });
      t.expect((await lensNow(t)) === 'runtime', 'Live is not on');
      await t.shot('live');
      await t.click('button', 'Blast radius', { settle: 1200 });
      t.expect(/select|pick/i.test(await text(t)), 'Blast radius with nothing picked does not ask for a pick');
      await pick(t, 'app.app.libs');
      await t.click('button', 'Blast radius', { settle: 1500 });
      t.expect((await lensNow(t)) === 'blast', 'Blast radius is not on');
      t.expect((await api(t, 'a.blast("app.app.libs").length')) > 1, 'nothing in the blast radius');
      await t.shot('blast');
      for (const [item, lens] of [[/^Access\b/, 'access'], [/^Changes\b/, 'changes'], [/^House rules\b/, 'rules'], [/^Possibly unused\b/, 'unused'], [/^Gaps\b/, 'gaps']]) {
        await lensMore(t);
        await t.click('menuitemradio', item, { settle: 1200 });
        const now = await api(t, 'a.lensState()');
        t.expect(now && (now.lens === lens || now.gaps === true && lens === 'gaps' || now.lens === lens), 'the lens ' + lens + ' is not on: ' + JSON.stringify(now));
      }
      await t.shot('gaps');
      await t.click('button', 'Structure', { settle: 1000 });
      t.expect((await lensNow(t)) === 'structure', 'Structure does not come back');
    },
  },
  {
    id: 'paths', group: 'main', features: ['ATLAS-16'],
    title: 'Possible paths: beads from a command, either direction, 1 to 4 steps, pause and close',
    run: async (t) => {
      await home(t);
      await pick(t, 'app.app.libs');
      await t.click('button', 'Possible paths', { settle: 1500 });
      await t.find('region', 'Possible paths');
      const p0 = await api(t, 'JSON.stringify(a.paths("app.app.libs","down",3))');
      t.expect(p0 && p0 !== 'null', 'no paths');
      await t.click('button', '◂ What calls it', { settle: 800 });
      await t.click('button', '1', { settle: 800 });
      await t.shot('paths');
      await t.click('button', 'Pause', { settle: 400 });
      await t.find('button', 'Play');
      await t.click('button', 'Close possible paths', { settle: 800 });
      await t.gone('region', 'Possible paths');
    },
  },
  {
    id: 'details-switch', group: 'main', features: ['ATLAS-13'],
    title: 'Show details adds the picked thing\'s address and the help lines in the legend; the browser keeps it',
    run: async (t) => {
      await home(t);
      await pick(t, 'app.app.libs');
      await t.notSee('app.app.libs Command', { timeout: 500 }).catch(() => {});
      const addrShown = () => t.eval(`[...document.querySelectorAll('*')].some(e=>e.children.length===0&&e.textContent.trim()==='app.app.libs'&&e.getClientRects().length&&getComputedStyle(e).display!=='none')`);
      t.expect(!(await addrShown()), 'the address shows with Show details off');
      await openSettings(t);
      await flip(t, 'Show details');
      await closeSettings(t);
      // the address shows on the card (before), or in the name's ⓘ with Show details (after, Dec 22)
      const seeAddr = async () => {
        if (await addrShown()) return true;
        if (await t.has('button', 'About libs')) { await t.click('button', 'About libs', { settle: 600 }); return addrShown(); }
        return false;
      };
      await t.until(seeAddr, 'the address to show with Show details on');
      await t.shot('details-on', { keepFocus: true });
      await t.press('Escape');
      await home(t, { query: '?k=' + Date.now() });
      await pick(t, 'app.app.libs');
      await t.until(seeAddr, 'Show details to be kept after a reload');
    },
  },
  {
    id: 'settings', group: 'settings', features: ['ATLAS-08', 'ATLAS-23', 'ATLAS-24', 'ATLAS-25'],
    title: 'Atlas settings: Floor, Motion, Turn slowly, Speed, Go to it, Make room, Ripple, Replay the opening, the counts',
    run: async (t) => {
      await home(t);
      await openSettings(t);
      await t.shot('settings');
      t.expect(/\d+ libraries · \d+ controls · \d+ commands/.test(await text(t)), 'no counts');
      for (const [name, expr] of [['Floor', 'a.wavesState().floor.shown'], ['Go to it', 'a.wavesState().fly'], ['Make room', 'a.wavesState().room']]) {
        const was = await isOn(t, name);
        await flip(t, name);
        t.expect((await isOn(t, name)) === !was, name + ' did not change');
        const st = await api(t, expr);
        t.expect(st === !was, name + ': the map says ' + JSON.stringify(st));
        await flip(t, name);
      }
      // Motion: on a fresh desktop browser it decides by the device; switch it on, then Turn slowly and Ripple work
      if (!(await isOn(t, 'Motion'))) await flip(t, 'Motion');
      t.expect(await isOn(t, 'Motion'), 'Motion does not turn on');
      t.expect((await api(t, 'a.wavesState().motion')) === true, 'the map has no motion');
      for (const name of ['Turn slowly', 'Ripple']) {
        const was = await isOn(t, name);
        await flip(t, name);
        t.expect((await isOn(t, name)) === !was, name + ' did not change');
        if (name === 'Turn slowly') t.expect((await api(t, 'a.wavesState().spin')) === !was, 'Turn slowly did not change the map');
      }
      if (!(await isOn(t, 'Turn slowly'))) await flip(t, 'Turn slowly');
      await t.find('slider', 'Turn speed, 1 to 10');
      await t.click('button', 'Replay the opening', { settle: 1500 });
      await openSettings(t);
      await flip(t, 'Motion');
      t.expect((await api(t, 'a.wavesState().motion')) === false, 'Motion does not turn off');
      // kept by this browser
      await home(t, { query: '?k=' + Date.now() });
      t.expect((await api(t, 'a.wavesState().motion')) === false, 'Motion off is not kept');
    },
  },
  {
    id: 'rebuild', group: 'settings', features: ['ATLAS-35'],
    title: 'Rebuild map reads every library again',
    run: async (t) => {
      await home(t);
      await openSettings(t);
      await t.click('button', 'Rebuild map', { settle: 500 });
      await t.until(async () => !(await t.eval(`[...document.querySelectorAll('button')].some(b=>/Rebuild map/.test(b.textContent)&&b.disabled)`)), 'the rebuild to finish', 60000);
      t.expect((await api(t, 'a.graph.nodes.length')) > 20, 'the map is empty after a rebuild');
    },
  },
  {
    id: 'arrange', group: 'main', features: ['ATLAS-22'],
    title: 'Arrange: Map, Layers, Weight, Who can reach it, Recent; Details lists the rings',
    run: async (t) => {
      await home(t);
      for (const [item, mode] of [[/^Layers\b/, 'layers'], [/^Weight\b/, 'weight'], [/^Who can reach it\b/, 'access']]) {
        await t.click('button', /^(ARRANGE|Arrange)\b/i, { settle: 600 });
        await t.click('menuitemradio', item, { settle: 2500 });
        const st = await api(t, 'a.arrangeState()');
        t.expect(st && st.mode === mode, 'Arrange is not ' + mode + ': ' + JSON.stringify(st));
      }
      t.expect(/ring|Ring|RING/.test(await text(t)), 'Details does not list the rings');
      await t.shot('arrange');
      await t.click('button', /^(ARRANGE|Arrange)\b/i, { settle: 600 });
      await t.click('menuitemradio', /^Map\b/, { settle: 2000 });
      t.expect((await api(t, 'a.arrangeState().mode')) === 'map', 'Map does not come back');
    },
  },
  {
    id: 'history', group: 'main', features: ['ATLAS-26'],
    title: 'History: light up what was edited, the slider, the window, Play',
    run: async (t) => {
      await home(t);
      await tab(t, 'History');
      t.expect((await api(t, 'a.wavesState().side')) === false, 'opening History turned on side view');
      await t.shot('history');
      const SW = /^(Replay edits|Light up what was edited)$/;
      if (await t.has('switch', SW)) await t.click('switch', SW); else await t.click('checkbox', SW);
      await t.sleep(2500);
      const st = await api(t, 'a.scrubState()');
      t.ctx.note = 'scrub ' + JSON.stringify(st).slice(0, 160);
      const win = /^(How far back an edit stays lit|Window)$/;
      await t.choose(win, 'Last week before the handle');
      t.expect((await api(t, 'a.scrubState().window')) === 604800000, 'the window did not change');
      await t.find('slider', 'Point in time');
    },
  },
  {
    id: 'views', group: 'views', features: ['ATLAS-28', 'ATLAS-27'],
    title: 'Views: tours, save what is on screen, open a saved view, delete it',
    run: async (t) => {
      await home(t);
      await t.click('button', 'Live', { settle: 1000 });
      await tab(t, 'Views');
      t.expect(/Tours|TOURS/.test(await text(t)), 'no Tours');
      await t.fill('textbox', /^(Save what is on screen|Name)$/, 'km one');
      await t.click('button', /^Save( view)?$/, { settle: 1500 });
      await t.until(async () => /Saved the view “km one”/.test(await text(t)), 'the view to be saved');
      await t.find('button', /^km one\b/);
      await t.click('button', 'Structure', { settle: 800 });
      await t.click('button', /^km one\b/, { settle: 2000 });
      t.expect((await lensNow(t)) === 'runtime', 'opening the view did not bring Live back');
      await t.shot('views');
      await t.click('button', 'Delete the view km one', { settle: 600 });
      if (await t.has('textbox', /km one|Type/)) {
        await t.shot('delete-confirm');
        await t.fill('textbox', /km one|Type/, 'km one');
        await t.click('button', /^Delete( view)?$/, { settle: 1500 });
      } else {
        await t.see('Click ✕ again');
        await t.click('button', 'Delete the view km one', { settle: 1500 });
      }
      await t.until(async () => /Deleted the view/.test(await text(t)), 'the view to be deleted');
      await t.gone('button', /^km one\b/);
    },
  },
  {
    id: 'view-kept', group: 'views', features: ['ATLAS-28'],
    title: 'Opening Atlas shows the last view',
    run: async (t) => {
      await home(t);
      await t.click('button', 'Live', { settle: 1000 });
      await tab(t, 'Views');
      await t.fill('textbox', /^(Save what is on screen|Name)$/, 'km last');
      await t.click('button', /^Save( view)?$/, { settle: 1500 });
      await t.until(async () => /Saved the view “km last”/.test(await text(t)), 'the view to be saved');
      await home(t, { query: '?k=' + Date.now() });
      await t.until(async () => (await lensNow(t)) === 'runtime', 'the last view (Live) to come back', 15000);
    },
  },
  {
    id: 'tour', group: 'main', features: ['ATLAS-27'],
    title: 'A tour: Next, Back, End tour',
    run: async (t) => {
      await home(t);
      await tab(t, 'Views');
      const has = await t.eval(`[...document.querySelectorAll('button')].some(b=>/\\d+ stops/.test(b.textContent)&&b.getClientRects().length)`);
      if (!has) { t.ctx.note = 'no tour fits this device (needs two of its stops)'; t.expect(/No tour fits/.test(await text(t)), 'no tours and no word why'); return; }
      await t.click('button', /\d+ stops/, { settle: 2000 });
      await t.find('region', 'Tour');
      await t.click('button', 'Next', { settle: 1500 });
      await t.click('button', 'Back', { settle: 1500 });
      await t.shot('tour');
      await t.click('button', 'End tour', { settle: 800 });
      await t.gone('region', 'Tour');
    },
  },
  {
    id: 'publish', group: 'publish', features: ['ATLAS-29'],
    title: 'Publish view: the name rule, then a new control in the library you choose',
    run: async (t) => {
      await home(t);
      await tab(t, 'Views');
      if (await t.has('combobox', 'Library')) await t.choose('Library', 'security');
      else await t.fill('textbox', 'Library', 'security');
      const CTL = /^(New control|Control name)$/;
      await t.fill('textbox', CTL, 'bad name!');
      await t.click('button', 'Publish view', { settle: 1000 });
      await t.see('letters, digits, - and _');
      await t.fill('textbox', CTL, 'km_view');
      await t.click('button', 'Publish view', { settle: 3000 });
      await t.until(async () => /Published|published|Wrote|security\.km_view/.test(await text(t)), 'the view to be published', 30000);
      await t.shot('published');
      const ctls = await t.http('A', '/app/read?lib=security&id=controls');
      t.expect(JSON.stringify(ctls).includes('km_view'), 'no control km_view in security');
    },
  },
  {
    id: 'edit', group: 'edit', features: ['ATLAS-11', 'ATLAS-12'],
    title: 'Edit description on a library saves it; pin and unpin a shape',
    run: async (t) => {
      await home(t);
      await pick(t, 'security');
      await t.click('button', /^edit description$/i, { settle: 800 });
      await t.fill('textbox', /What is this|Description/i, 'Users, groups and who may run what (kitmove).');
      await t.click('button', /^save description$/i, { settle: 3000 });
      await t.until(async () => /Description saved/.test(await text(t)), 'the description to be saved', 30000);
      t.expect(/\(kitmove\)/.test(String(await api(t, 'a.graph.by.security.d'))), 'the library\'s description did not change on the map');
      await t.click('button', /^pin$/i, { settle: 800 });
      await t.click('button', /^pin here$/i, { settle: 1500 });
      await t.until(async () => /Pinned/.test(await text(t)), 'the pin to take', 15000);
      t.expect(Object.keys((await api(t, 'a.pins()')) || {}).includes('security'), 'no pin');
      await t.click('button', /^unpin$/i, { settle: 1500 });
      t.expect(!Object.keys((await api(t, 'a.pins()')) || {}).includes('security'), 'still pinned');
    },
  },
  {
    id: 'open-in-dev', group: 'main', features: ['ATLAS-10'],
    title: 'Open in Development opens the picked command in Development, in a new tab',
    run: async (t) => {
      await t.beforeLoad(`window.__kmOpened=[];(()=>{const o=window.open;window.open=function(u){const w={location:{set href(v){window.__kmOpened.push(v)}},close(){},opener:null};if(u)window.__kmOpened.push(u);return w;};})()`);
      await home(t);
      await pick(t, 'app.app.libs');
      await t.click('button', 'Open in Development', { settle: 2500 });
      const opened = await t.eval('window.__kmOpened');
      t.expect((opened || []).some((u) => /\/dev\/index\.html#\/bench\/app\/[^/]+\/cmd\/libs/.test(u)), 'Development was not opened on app › libs: ' + JSON.stringify(opened));
    },
  },
  {
    id: 'focus-address', group: 'main', features: ['ATLAS-34'],
    title: '#focus=<address> opens Atlas with that thing picked',
    run: async (t) => {
      await home(t, { hash: '#focus=security.security' });
      await t.until(async () => (await sel(t)) === 'security.security', 'security.security to be picked', 20000);
      await t.shot('focus');
    },
  },
  {
    id: 'outline', group: 'main', features: ['ATLAS-33'],
    title: 'Show as a list: the outline of libraries and controls; and back to the 3D map',
    run: async (t) => {
      await home(t);
      if (!(await t.has('button', 'Show as a list'))) await openSettings(t);
      await t.click('button', 'Show as a list', { settle: 1500 });
      await t.until(outlineShown(t), 'the outline');
      t.expect(await t.eval(`!document.querySelector('canvas') || !document.querySelector('canvas').getClientRects().length || document.querySelector('canvas').closest('[hidden]') !== null`), 'the 3D map still shows');
      await t.shot('outline');
      if (!(await t.has('button', 'Show the 3D map'))) await openSettings(t);
      await t.click('button', 'Show the 3D map', { settle: 2000 });
      t.expect(await t.eval(`!!document.querySelector('canvas') && !document.querySelector('canvas').closest('[hidden]')`), 'the 3D map does not come back');
    },
  },
  {
    id: 'list-address', group: 'main', features: ['ATLAS-33'],
    title: '?view=list opens the outline straight away',
    run: async (t) => {
      await home(t, { query: '?view=list', list: true });
      await t.until(outlineShown(t), 'the outline');
      await t.shot('list');
    },
  },
  {
    id: 'peers', group: 'peers', features: ['ATLAS-30', 'ATLAS-31', 'ATLAS-32'],
    title: 'A peer on the outer ring: its card, open its atlas, close it, compare apps',
    run: async (t) => {
      const b = (await t.http('B', '/peer/info')).data.uuid;
      await home(t, { hash: '#focus=peer~' + b });
      await t.until(async () => (await sel(t)) === 'peer~' + b, 'B to be picked', 30000);
      await t.until(async () => /connected/.test(await text(t)), 'B\'s card');
      const s = await text(t);
      t.expect(/transports/i.test(s) && /last contact/i.test(s), 'the card lacks the connection facts');
      await t.click('button', /open this peer's atlas/i, { settle: 3000 });
      await t.until(async () => (await api(t, `a.graph.nodes.filter(n=>n.via).length`)) > 0, 'B\'s atlas to load', 45000);
      await t.shot('peer-atlas');
      await t.click('button', /close its atlas/i, { settle: 1500 });
      t.expect((await api(t, `a.graph.nodes.filter(n=>n.via).length`)) === 0, 'B\'s atlas is still drawn');
      if (!(await t.state('button', 'Compare apps')).disabled) {
        await t.click('button', 'Compare apps', { settle: 4000 });
        await t.until(async () => /Compared with|newer|older|only on|same/i.test(await text(t)), 'the comparison', 30000);
        await t.shot('compare');
      } else t.ctx.note = 'Compare apps is off: B not connected';
    },
  },
  {
    id: 'keyboard', group: 'keys', features: ['ATLAS-05', 'ATLAS-06'],
    title: 'Keys: / goes to the search, F zooms to the pick, V side view, Esc back; Tab reaches the lenses',
    run: async (t) => {
      await home(t);
      await t.press('/');
      t.expect(await t.eval(`document.activeElement && /Search the map/.test(document.activeElement.getAttribute('aria-label')||document.activeElement.placeholder||'')`), '/ does not go to the search');
      await t.press('Escape');
      await pick(t, 'app.app');
      await t.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
      await t.click('button', 'Whole map', { settle: 1200 });
      const c0 = await cam(t);
      await t.press('f');
      await t.sleep(1800);
      t.expect((await cam(t)) !== c0, 'F did not zoom to the pick');
      await t.press('v');
      await t.sleep(2200);
      t.expect((await api(t, 'a.wavesState().side')) === true, 'V did not turn side view on');
      await t.press('v');
      await t.sleep(2200);
      let ok = false;
      for (let i = 0; i < 60 && !ok; i++) { await t.press('Tab'); ok = await t.eval(`(document.activeElement&&document.activeElement.textContent||'').trim()==='Knowledge'`); }
      t.expect(ok, 'Tab never reaches the Knowledge lens');
      await t.press('Enter');
      await t.sleep(1000);
      t.expect((await lensNow(t)) === 'knowledge', 'Enter on Knowledge does not switch the lens');
      await t.shot('keyboard', { keepFocus: true });
    },
  },
  {
    id: 'narrow', group: 'narrow', features: ['ATLAS-01', 'ATLAS-09', 'ATLAS-06'],
    title: 'At 390 px with touch: the map, the search, a picked thing\'s card',
    run: async (t) => {
      await t.viewport(390, 844, true);
      await home(t);
      await t.shot('phone-map');
      await pick(t, 'app.app.libs');
      await t.until(async () => /Who can run it/i.test(await text(t)), 'the card', 15000);
      await t.shot('phone-card');
      // with the card up, the map's search is still at hand
      await searchFor(t, 'security.security');
      await t.press('Enter');
      await t.until(async () => (await api(t, 'a.viewState().selection')) === 'security.security', 'the second pick', 15000);
    },
  },
  {
    id: 'frame-meter', group: 'main', features: ['ATLAS-L03'],
    title: '?fps shows the frame meter over the map',
    run: async (t) => {
      await home(t, { query: '?fps' });
      await t.until(async () => /\d+ fps|still/.test(await text(t)) && /shapes · floor/.test(await text(t)), 'the frame meter', 20000);
      t.expect((await api(t, 'a.fpsState().on')) === true, 'the meter is off');
      await t.shot('fps');
    },
  },
  {
    id: 'help', group: 'main', features: ['ATLAS-L01'],
    title: '? opens Atlas help on the right',
    run: async (t) => {
      await home(t);
      await t.click('link', 'Help', { settle: 800 });
      await t.find('heading', 'Atlas help');
      await t.see('work in progress');
      await t.shot('help');
    },
  },
  {
    id: 'panel', group: 'main', features: ['ATLAS-L04', 'ATLAS-09'],
    title: 'The panel hides; the Panel button and a pick bring it back',
    run: async (t) => {
      await home(t);
      await t.click('button', 'Hide the panel', { settle: 800 });
      await t.gone('tab', 'Details');
      await t.shot('panel-hidden');
      await t.click('button', 'Panel', { settle: 800 });
      await t.find('tab', 'Details');
      await t.click('button', 'Hide the panel', { settle: 800 });
      await pick(t, 'app.app.libs');
      await t.find('tab', 'Details');
      await t.until(async () => /Who can run it/i.test(await text(t)), 'the card', 15000);
    },
  },
  {
    id: 'signed-out', group: 'main', features: [],
    title: 'Nobody signed in: every Atlas command is for admins',
    run: async (t) => {
      await t.open(PAGE, { as: null, settle: 4000 });
      t.ctx.note = 'lands on ' + (await t.eval('location.pathname'));
      await t.shot('signed-out');
    },
  },
  {
    id: 'non-admin', group: 'main', features: [],
    title: 'A signed-in user who is not an admin',
    run: async (t) => {
      await t.open(PAGE, { as: 'tester', settle: 4000 });
      t.ctx.note = 'lands on ' + (await t.eval('location.pathname')) + ': ' + (await text(t)).slice(0, 120).replace(/\s+/g, ' ');
      await t.shot('non-admin');
    },
  },

  // ---------------------------------------------------------------- an older Newbound
  // The moved page on a device whose Newbound is older than the kit it needs:
  // it must say so clearly, never stay empty. Faked in the page (Calls'
  // tasks): app.ui's version reads 4, or app.ui never calls uiReady. Before
  // the move the page doesn't need the kit's newer parts, so it simply works.
  {
    id: 'old-newbound', group: 'main', features: [],
    title: 'On an older Newbound (kit v4), Atlas says it needs a newer one, with Peers and All apps',
    run: async (t) => {
      await t.beforeLoad(`(()=>{Object.defineProperty(HTMLBodyElement.prototype,'ui',{configurable:true,get(){return this.__kmui},set(v){Object.defineProperty(v,'version',{configurable:true,get(){return 4},set(){}});this.__kmui=v;}});})()`);
      await t.open(PAGE, { settle: 1500 });
      const st = await t.until(pageState(t), 'the page draws', 30000);
      t.ctx.note = st === 'message' ? 'says it needs a newer Newbound' : 'works (not on the kit)';
      t.expect(st === 'message' || !(await onKit(t)), 'the page is on the kit, yet it started on an older Newbound');
      if (st === 'message') {
        await t.find('heading', 'Atlas'); await t.find('link', 'Open Peers'); await t.find('link', 'All apps');
        const shown = await t.eval(`[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.innerText.trim()).filter(Boolean)`);
        t.expect(!shown.some((b) => /Structure|Zoom in|Whole map/.test(b)), 'the page shows through: ' + shown.join(', '));
      }
      await t.shot('old-newbound');
    },
  },
  {
    id: 'no-ui-ready', group: 'main', features: [],
    title: 'If app.ui never calls uiReady, Atlas says it needs a newer Newbound within 10 seconds, never an empty page',
    run: async (t) => {
      await t.beforeLoad(`(()=>{Object.defineProperty(HTMLBodyElement.prototype,'ui',{configurable:true,get(){return this.__kmui},set(v){Object.defineProperty(v,'ready',{configurable:true,get(){return function(){}},set(){}});this.__kmui=v;}});})()`);
      await t.open(PAGE, { settle: 1500 });
      const st = await t.until(pageState(t), 'something on the page', 30000);
      t.ctx.note = st;
      t.expect(st === 'message' || !(await onKit(t)), 'the page is on the kit, yet it started without uiReady');
      await t.shot('no-ui-ready');
    },
  },

  ...themeTasks(PAGE),
];

export { home, pick, tab, openSettings, flip, api };
