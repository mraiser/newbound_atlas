var me = this;
var ME = $('#' + me.UUID)[0];

// atlas.atlas - the mind map's front-end. The graph comes whole from
// send_graph (a projection of the store; nothing here writes). This control
// computes the layout, feeds it to ONE hosted 3D object (atlas.field on
// app.scenehost) as state arrays, and owns search, filters and the detail
// card. Without WebGL the same graph is shown as an outline.
//
// api: me.focus(addr) selects a node; me.setKind(kind, on), me.setEdge(kind,
// on), me.setGaps(on) drive the filters; me.graph is the loaded graph.
// me.lens(name[, addr]) looks at the SAME loaded graph another way: structure |
// knowledge | intent | runtime | blast (addr, or the selected node) | gaps.
// A lens never fetches: it only changes which kinds and links are drawn and
// what is lit. me.lensState() says which lens is on; me.blast(addr) returns
// the addresses in a node's blast radius without changing the view.
// The time scrubber replays the patch journals over the same loaded graph:
// me.history(lib, since, limit, cb) reads them (send_history - the one fetch,
// never send_graph); me.scrub(t) lights the controls, and the command or facet
// an entry names, edited at or before t within the window, and shows the label
// of the entry under the handle; me.scrub(null) switches it off;
// me.scrubWindow(ms) sets how far back an edit stays lit (0 = everything
// before t); me.play(ms) / me.stop() step through the entries;
// me.scrubState() says where the handle is and what is lit.
// Pins and saved views: me.pin(addr[, pos]) keeps a node at a position the
// layout did not choose (what it contains moves with it), me.unpin(addr) gives
// it back, me.pins() lists them. me.viewState() is what is on screen - lens,
// filters, selection, search text, pins, scrubber position - and
// me.applyView(view) shows one without fetching the graph. me.saveView(name),
// me.loadView(name), me.deleteView(name) and me.views(cb) keep views on this
// instance through send_view (runtime-library records; nothing in a tracked
// library). A page load restores ?view=<name>, else the last view.
// me.publishView(lib, name) writes the view as a new control with a static
// scene facet through dev.code.create_control / write_control_scene /
// set_control_meta.
// Peers: every peer this instance knows is a node (kind peer, address
// peer~<uuid>) on an outer ring, read with the graph. me.peers() lists them.
// me.openPeer(uuid[, focus, depth, kinds, cb]) asks that peer for its own atlas
// (send_peer_graph - a deliberate load, the one fetch a lens or filter never
// makes) and draws it small beyond the peer's node; its nodes are read-only
// here and carry via (the peer) and ra (their address there).
// me.closePeer(uuid) drops it again. Nothing about a peer is saved in a view.

var G = { nodes: [], edges: [], by: {}, adj: {}, kids: {} };
var POS = {};
var sel = null;
var host = null;
var listMode = false;
// claim and plan nodes come from atlas providers (the agent library's claims,
// curation traces and plan board); the map draws whatever kinds it is given.
var kindsOn = { instance: true, library: true, control: true, command: true, facet: true, timer: true, event: true, asset: false, claim: false, plan: true, runtime: false, peer: true };
var edgesOn = { calls: false, mounts: false, uses: false };
var EGROUP = { knowledge: ['source', 'about', 'contradicts', 'corroborates', 'relates'], intent: ['parent', 'mentions'], runtime: ['holds', 'runs', 'tracks'] };
// ── lenses: other ways to look at the graph that is already loaded. A lens
// adds kinds and link kinds to what the filters show and decides what is lit;
// it never calls send_graph or send_index.
var lens = 'structure';
var blastAddr = null;
var BLAST = { mounts: 1, calls: 1, uses: 1, source: 1 };   // the links a change travels back along
var LENS = {
  knowledge: { kinds: { claim: 1 }, edges: { source: 1, about: 1, contradicts: 1, corroborates: 1, relates: 1 } },
  intent: { kinds: { plan: 1 }, edges: { parent: 1, mentions: 1 } },
  runtime: { kinds: { runtime: 1, timer: 1, event: 1 }, edges: { holds: 1, runs: 1, tracks: 1 } },
  blast: { kinds: { command: 1, facet: 1, claim: 1, runtime: 1 }, edges: {} }
};
var linking = null;   // {from, to, kind} while a link is being drawn from the card
var flash = null;     // {a, t, bad}: one message for the next card of node a
var LINK_KINDS = ['relates', 'uses', 'calls', 'mounts', 'about', 'corroborates', 'contradicts'];
var LAYER = { facet: 2.3, command: 3, timer: 3.6, event: 3.6, claim: 4.4, plan: 5.4, runtime: 7.6 };
var SETTLED = { completed: 1, done: 1, abandoned: 1 };
var gaps = false;
var pins = {};        // {addr: {x, y, z}}: nodes that keep a position the layout did not choose
var viewName = '';    // the saved view on screen, when there is one

var TPL = { instance: 'root', library: 'lib', control: 'ctl', command: 'cmd', facet: 'fac', timer: 'tim', event: 'tim', asset: 'ast', claim: 'clm', plan: 'pln', runtime: 'tim', peer: 'peer' };
var ARR = { root: 'roots', lib: 'libs', ctl: 'ctls', cmd: 'cmds', fac: 'facs', tim: 'tims', ast: 'asts', clm: 'clms', pln: 'plns', peer: 'peers' };
var TONE = { instance: 'good', library: 'accent', control: 'human', command: 'surface', facet: 'ink', timer: 'agent', event: 'agent', asset: 'paper', claim: 'paper', plan: 'agent', runtime: 'good', peer: 'accent' };
var ETONE = { contains: 'wire', calls: 'human', mounts: 'good', uses: 'accent', plugs: 'agent', fires: 'danger',
  source: 'accent', about: 'accent', contradicts: 'danger', corroborates: 'good', parent: 'agent', mentions: 'human', relates: 'accent',
  holds: 'wire', runs: 'good', tracks: 'accent', peers: 'wire', atlas: 'accent' };
var OUT_WORD = { contains: 'contains', calls: 'calls', mounts: 'mounts', uses: 'uses', plugs: 'plugs into', fires: 'fires',
  source: 'rests on', about: 'is about', contradicts: 'contradicts', corroborates: 'corroborates', parent: 'is part of', mentions: 'mentions', relates: 'relates to', holds: 'holds', runs: 'runs', tracks: 'tracks', peers: 'knows the peer', atlas: 'shows the atlas' };
var IN_WORD = { contains: 'part of', calls: 'called by', mounts: 'mounted by', uses: 'used by', plugs: 'plugged into by', fires: 'fired by',
  source: 'source of', about: 'described by', contradicts: 'contradicted by', corroborates: 'corroborated by', parent: 'has parts', mentions: 'mentioned by', relates: 'related from', holds: 'held by', runs: 'run by', tracks: 'tracked by', peers: 'a peer of', atlas: 'the atlas of' };
var GA = 2.39996;   // the golden angle: children fill a disc, never a line
var PEER_SCALE = 0.3;   // a peer's own atlas is drawn small, beyond its node on the outer ring
var WS = 0.4;   // world scale of what is drawn: layout and pins keep their own units; the whole map then fits inside the stage's wheel range (dist <= 80)
var PEER_KINDS = 'instance,library,control';   // what 'open this peer's atlas' asks for: small on purpose
var lastR = null;       // the last answer of send_graph: this instance's graph
var PEERG = {};         // {uuid: {nodes: {addr: node}, edges: {id: edge}, root, count}}: peers' atlases opened beside it

function q(s) { return $(ME).find(s); }
function vis(n) { return !!(n && TPL[n.k] && (kindsOn[n.k] || (LENS[lens] && LENS[lens].kinds[n.k]))); }

// the addresses in the blast radius of addr: addr itself, then everything that
// mounts, calls or uses it or holds a claim whose source it is, and so on back
// along incoming links. A control also stands for its own facets and commands.
function blastSet(addr) {
  var lit = {}, todo = [];
  function add(a) { if (!lit[a] && G.by[a]) { lit[a] = 1; todo.push(a); } }
  add(addr);
  var n = G.by[addr];
  if (n && n.k === 'control') (G.kids[addr] || []).forEach(function (k) {
    var c = G.by[k];
    if (c && (c.k === 'command' || c.k === 'facet')) add(k);
  });
  while (todo.length) {
    (G.adj[todo.pop()] || []).forEach(function (x) { if (!x.out && BLAST[x.e.k]) add(x.o); });
  }
  return lit;
}
// what the current lens lights: {addr: 1}, or null when the lens dims nothing
function litSet() {
  var lit = {};
  if (lens === 'blast') return (blastAddr && G.by[blastAddr]) ? blastSet(blastAddr) : null;
  if (lens === 'knowledge' || lens === 'intent') {
    var kind = lens === 'knowledge' ? 'claim' : 'plan', want = LENS[lens].edges;
    G.nodes.forEach(function (n) { if (n.k === kind) lit[n.a] = 1; });
    G.edges.forEach(function (e) {
      if (want[e.k]) { lit[e.f] = 1; lit[e.t] = 1; }
      else if (e.k === 'contains' && G.by[e.t].k === kind) lit[e.f] = 1;   // the domain that holds it
    });
    return lit;
  }
  if (lens === 'runtime') {
    lit['~'] = 1;
    G.nodes.forEach(function (n) { if (n.k === 'runtime' || n.k === 'timer' || n.k === 'event') lit[n.a] = 1; });
    G.edges.forEach(function (e) {
      var f = G.by[e.f], t = G.by[e.t];
      if (f.k === 'runtime' || t.k === 'runtime') { lit[e.f] = 1; lit[e.t] = 1; }
      else if (e.k === 'fires') lit[e.t] = 1;   // the command a registered timer or event runs
    });
    return lit;
  }
  return null;
}
// is this link drawn because of the lens (beyond what the links filters ask for)?
function lensEdge(e, lit) {
  if (!lit) return false;
  if (lens === 'blast') return !!(BLAST[e.k] && lit[e.f] && lit[e.t]);
  if (LENS[lens].edges[e.k]) return true;
  if (lens === 'runtime') return e.k === 'fires' || ((e.k === 'mounts' || e.k === 'plugs') && G.by[e.f].k === 'runtime');
  return false;
}

// ── the time scrubber: replays the patch journals (send_history) over the
// graph that is already loaded. It only changes what is lit.
var H = null;              // {entries (oldest first), from, to, truncated} once read
var scrubT = null;         // the time under the handle, or null when the scrubber is off
var scrubWin = 86400000;   // how far back from the handle an edit stays lit (0 = everything before)
var playing = null;

// the node an entry names beyond its control: a command or a facet the map holds
function entryNode(e) {
  var c = e.lib + '.' + e.ctl;
  if (e.cmd && G.by[c + '.' + e.cmd]) return c + '.' + e.cmd;
  if (e.facet && G.by[c + '#' + e.facet]) return c + '#' + e.facet;
  return null;
}
// what the handle lights: {lit {addr: 1}, cur (the entry under the handle), count
// (entries inside the window)}, or null when the scrubber is off
function scrubInfo() {
  if (!H || scrubT === null) return null;
  var lit = {}, cur = null, n = 0, lo = scrubWin > 0 ? scrubT - scrubWin : -Infinity;
  for (var i = 0; i < H.entries.length; i++) {
    var e = H.entries[i];
    if (e.time > scrubT) break;   // oldest first
    cur = e;
    if (e.time <= lo) continue;
    n++;
    var c = e.lib + '.' + e.ctl, a = entryNode(e);
    if (G.by[c]) lit[c] = 1;
    if (a) lit[a] = 1;
  }
  return { lit: lit, cur: cur, count: n };
}
function scrubText(sc) {
  var e = sc.cur;
  if (!e) return 'Before the first recorded edit.';
  return new Date(e.time).toLocaleString() + ' · ' + e.lib + '.' + e.ctl + (e.cmd ? '.' + e.cmd : (e.facet ? ' #' + e.facet : '')) +
    ' - ' + (e.label || '(no reason given)') + (e.author ? ' · ' + e.author : '') +
    ' · ' + sc.count + (sc.count === 1 ? ' edit' : ' edits') + ' lit' + (H.truncated ? ' · older edits not loaded' : '');
}
function stopPlay() { if (playing) { clearInterval(playing); playing = null; } }
function syncScrub() {
  var sc = scrubInfo(), on = !!sc;
  q('.atlas-scrub-on').prop('checked', on);
  q('.atlas-scrub-play').prop('disabled', !on).text(playing ? 'stop' : 'play');
  q('.atlas-scrub-win').prop('value', String(scrubWin));
  var range = q('.atlas-scrub-range'), lab = q('.atlas-scrub-label');
  range.prop('disabled', !on);
  if (listMode && G.nodes.length) outline();   // the outline shows the replay as marked rows
  if (!on) { lab.prop('hidden', true); return; }
  range.prop('min', H.from).prop('max', H.to).prop('value', scrubT);
  lab.text(scrubText(sc)).prop('hidden', false);
}

function note(msg) {
  var el = q('.atlas-note');
  if (!msg) { el.prop('hidden', true); return; }
  el.text(msg).prop('hidden', false);
}

// ── the graph ───────────────────────────────────────────────────────────────
function ingest(r) {
  lastR = r;
  G = { nodes: (r.nodes || []).slice(), edges: (r.edges || []).slice(), by: {}, adj: {}, kids: {}, held: {}, ring: {} };
  G.nodes.forEach(function (n) { G.by[n.a] = n; });
  // the peers' atlases that were opened sit beside the local graph: their
  // addresses are prefixed peer~<uuid>~, so they cannot collide with it
  Object.keys(PEERG).forEach(function (u) {
    var pg = PEERG[u], a;
    if (!G.by['peer~' + u]) { delete PEERG[u]; return; }   // the peer is no longer known here
    for (a in pg.nodes) if (!G.by[a]) { G.by[a] = pg.nodes[a]; G.nodes.push(pg.nodes[a]); }
    for (a in pg.edges) if (G.by[pg.edges[a].f] && G.by[pg.edges[a].t]) G.edges.push(pg.edges[a]);
  });
  G.edges.forEach(function (e) {
    (G.adj[e.f] = G.adj[e.f] || []).push({ o: e.t, e: e, out: true });
    (G.adj[e.t] = G.adj[e.t] || []).push({ o: e.f, e: e, out: false });
    if (e.k === 'contains') (G.kids[e.f] = G.kids[e.f] || []).push(e.t);
    if (e.k === 'holds') (G.held[e.f] = G.held[e.f] || []).push(e.t);   // the runtime tree
    if (e.k === 'peers') (G.ring[e.f] = G.ring[e.f] || []).push(e.t);   // the peers an instance knows
  });
  if (lens === 'blast' && !G.by[blastAddr]) { lens = 'structure'; blastAddr = null; syncLens(); }
  me.graph = G;
  var c = r.counts || {};
  q('.atlas-counts').text((c.library || 0) + ' libraries · ' + (c.control || 0) + ' controls · ' +
    (c.command || 0) + ' commands · ' + (c.claim || 0) + ' claims · ' + (c.plan || 0) + ' plan items · ' +
    (r.edge_count || 0) + ' links');
  me.providers = r.providers || [];
  var bad = me.providers.filter(function (p) { return p.error; });
  if (bad.length) note('A map provider failed: ' + bad.map(function (p) { return p.provider + ' - ' + p.error; }).join('; '));
}

function load(done) {
  send_graph('', 0, 'all', function (r) {
    if (!r || r.status !== 'ok') { note('The map could not be loaded: ' + ((r && r.msg) || 'no answer')); return; }
    ingest(r);
    layout();
    if (done) done();
  });
}

// ── layout: deterministic. Libraries on a ring, each library's controls on
// its own ring, a control's commands/facets/timers on a disc above it.
// Height is the layer: library 0, control 1.5, facet 2.3, command 3, timer 3.6,
// claim 4.4 (knowledge sits above the code it is about), plan 5.4 (intent on top).
function kidsOf(a, kind) {
  return (G.kids[a] || []).filter(function (k) {
    var n = G.by[k];
    return n && vis(n) && (!kind || n.k === kind);
  });
}
function leaves(c) {
  return (G.kids[c] || []).filter(function (k) { var n = G.by[k]; return n && vis(n); });
}
// place(root, ox, oz, sc[, list]): one instance's graph around (ox, 0, oz) at
// scale sc; list collects the addresses it placed. Returns how far it reaches
// from its centre, in map units. The local instance is place('~', 0, 0, 1); a
// peer's opened atlas is the same layout, small, beyond the peer's node.
function place(root, ox, oz, sc, list) {
  function put(a, x, y, z) { POS[a] = { x: ox + x * sc, y: y * sc, z: oz + z * sc }; if (list) list.push(a); }
  var libs = (G.kids[root] || []).filter(function (l) { return G.by[l] && G.by[l].k === 'library'; });
  var crad = {}, lrad = {}, outer = {}, circ = {}, total = 0, maxo = 0;
  libs.forEach(function (l) {
    var cs = kidsOf(l, 'control');
    var sum = 0, maxc = 0;
    cs.forEach(function (c) {
      crad[c] = 0.34 * Math.sqrt(leaves(c).length) + 0.45;
      sum += 2 * crad[c] + 0.4;
      if (crad[c] > maxc) maxc = crad[c];
    });
    circ[l] = sum;
    lrad[l] = cs.length <= 1 ? 0 : Math.max(sum / (2 * Math.PI), maxc + 1.1);
    var na = kidsOf(l, 'asset').length;
    outer[l] = Math.max(lrad[l] + maxc + 0.6, 0.3 * Math.sqrt(na) + 0.8, 1.4);
    if (outer[l] > maxo) maxo = outer[l];
    total += 2 * outer[l] + 1.2;
  });
  var R = Math.max(total / (2 * Math.PI), 5);
  put(root, 0, 0, 0);
  var ang = 0;
  libs.forEach(function (l) {
    var span = (2 * outer[l] + 1.2) / total * 2 * Math.PI;
    var a = ang + span / 2;
    ang += span;
    var lx = Math.cos(a) * R, lz = Math.sin(a) * R;
    put(l, lx, 0, lz);
    var acc = a + Math.PI;   // the first control faces the centre
    kidsOf(l, 'control').forEach(function (c) {
      var w = circ[l] > 0 ? (2 * crad[c] + 0.4) / circ[l] * 2 * Math.PI : 0;
      var ca = acc + w / 2;
      acc += w;
      var cx = lx + Math.cos(ca) * lrad[l], cz = lz + Math.sin(ca) * lrad[l];
      put(c, cx, 1.5, cz);
      leaves(c).forEach(function (k, i) {
        var kk = G.by[k].k;
        var r = 0.34 * Math.sqrt(i + 0.5), t = i * GA;
        put(k, cx + Math.cos(t) * r, LAYER[kk] || 3.6, cz + Math.sin(t) * r);
      });
    });
    kidsOf(l, 'asset').forEach(function (k, i) {
      var r = 0.3 * Math.sqrt(i + 0.5), t = i * GA;
      put(k, lx + Math.cos(t) * r, -1.2, lz + Math.sin(t) * r);
    });
  });
  // what is live on this instance sits over the centre, above the plan layer:
  // one group per registry on a small ring, its entries on a disc above it.
  var groups = (G.held[root] || []).filter(function (a) { return vis(G.by[a]); });
  groups.forEach(function (ga, gi) {
    var t = gi / groups.length * 2 * Math.PI;
    var gx = Math.cos(t) * 2.4, gz = Math.sin(t) * 2.4;
    put(ga, gx, 6.6, gz);
    (G.held[ga] || []).filter(function (a) { return vis(G.by[a]); }).forEach(function (a, i) {
      var r = 0.3 * Math.sqrt(i + 0.5), tt = i * GA;
      put(a, gx + Math.cos(tt) * r, LAYER.runtime, gz + Math.sin(tt) * r);
    });
  });
  // the peers this instance knows stand on a ring outside its libraries; a
  // peer whose own atlas was opened has it beyond its node, on the same ray
  var reach = R + maxo;
  var ps = ((G.ring || {})[root] || []).filter(function (a) { return vis(G.by[a]); });
  if (ps.length) {
    var Rp = reach + 3;
    reach = Rp + 0.6;
    ps.forEach(function (a, i) {
      var t = (i + 0.5) / ps.length * 2 * Math.PI;
      put(a, Math.cos(t) * Rp, 0, Math.sin(t) * Rp);
      var pr = a + '~~';
      if (!G.by[pr] || !vis(G.by[pr])) return;
      var sub = [];
      var ext = place(pr, 0, 0, sc * PEER_SCALE, sub);
      var dist = (Rp + 1.2) * sc + ext;
      var dx = ox + Math.cos(t) * dist, dz = oz + Math.sin(t) * dist;
      sub.forEach(function (k) { POS[k].x += dx; POS[k].z += dz; if (list) list.push(k); });
      if (Rp + 1.2 + 2 * ext / sc > reach) reach = Rp + 1.2 + 2 * ext / sc;
    });
  }
  return reach * sc;
}
function layout() {
  POS = {};
  place('~', 0, 0, 1);
  applyPins();   // a pinned node keeps its saved position
}

function radius(n) { return radius0(n) * (n.via ? PEER_SCALE : 1); }   // what is read from a peer is drawn small
function radius0(n) {
  switch (n.k) {
    case 'peer': return 0.5;
    case 'instance': return 0.8;
    case 'library': return 0.45 + 0.05 * Math.sqrt(n.ctls || 0);
    case 'control': return 0.2 + 0.03 * Math.sqrt(n.cmds || 0);
    case 'command': return 0.14 + Math.min(0.2, (n.s || 0) / 60000);
    case 'facet': return 0.09 + Math.min(0.1, (n.s || 0) / 120000);
    case 'asset': return 0.14;
    case 'claim': return 0.1 + Math.min(0.08, (n.s || 0) / 10000);
    case 'plan': return 0.16;
    case 'runtime': return n.rk === 'group' ? 0.3 : 0.13;
    default: return 0.12;
  }
}

// ── the scene feed: fill the host's state arrays, then ONE setState (each
// setState re-syncs every collection, so the rest are assigned directly).
// what is drawn: the host's state arrays, computed from the graph, the filters,
// the lens, the scrubber and the pins. push() hands them to the 3D host;
// publishView() writes them into a static scene.
function frame() {
  var near = null;
  if (sel && G.by[sel]) {
    near = {};
    near[sel] = 1;
    (G.adj[sel] || []).forEach(function (x) { near[x.o] = 1; });
  }
  var lensLit = litSet();   // the lens: what stays lit when nothing is selected
  var sc = scrubInfo();     // the time scrubber, when on, decides what is lit instead
  var lit = sc ? sc.lit : lensLit;
  var arrs = { roots: [], libs: [], ctls: [], cmds: [], facs: [], tims: [], asts: [], clms: [], plns: [], peers: [] };
  G.nodes.forEach(function (n) {
    var p = POS[n.a];
    if (!p || !vis(n)) return;
    var o = 1;
    if (near) o = near[n.a] ? 1 : 0.16;
    else if (lit) o = lit[n.a] ? 1 : 0.12;
    else if (gaps) o = n.nodesc ? 1 : 0.25;
    // a claim the domain does not hold, or a settled plan item, is drawn faint
    // a notion (inferred, not yet kept by the owner) is a ghost until kept or forgotten
    else if (n.held === false || isNotion(n) || (n.k === 'plan' && SETTLED[n.lifecycle])) o = 0.45;
    else if (n.k === 'peer' && !n.connected) o = 0.5;   // known, but not connected now
    var tone = (gaps && n.nodesc) ? 'danger' : TONE[n.k];
    if (n.k === 'claim' && n.stale) tone = 'danger';   // its source facet changed
    if (n.k === 'peer' && n.connected) tone = 'good';
    if (lens === 'blast' && n.a === blastAddr) tone = 'danger';   // where the change starts
    arrs[ARR[TPL[n.k]]].push({ a: n.a, x: p.x * WS, y: p.y * WS, z: p.z * WS, r: radius(n) * WS, tone: tone, o: o });
  });
  var lines = [], seen = {};
  function addLine(e, tone) {
    var f = G.by[e.f], t = G.by[e.t];
    if (!vis(f) || !vis(t) || !POS[e.f] || !POS[e.t]) return;
    var id = e.f + '>' + e.t + '>' + e.k;
    if (seen[id]) return;
    seen[id] = 1;
    if (e.k === 'source' && f.stale) tone = 'danger';   // a drifted source is a broken link
    lines.push({ id: id, from: TPL[f.k] + ':' + e.f, to: TPL[t.k] + ':' + e.t, tone: tone || ETONE[e.k] || 'wire' });
  }
  G.edges.forEach(function (e) {
    if (e.k === 'contains') {
      var fk = G.by[e.f].k, tk = G.by[e.t].k;
      if (fk === 'instance' || (fk === 'library' && tk === 'control')) addLine(e, 'wire');
    } else if (e.k === 'peers' || e.k === 'atlas' || edgesOn[e.k] || lensEdge(e, lensLit)) addLine(e);
  });
  if (near) (G.adj[sel] || []).forEach(function (x) { addLine(x.e); });

  var tags = [], tagged = {};
  function tag(a, sz) {
    var n = G.by[a], p = POS[a];
    if (!n || !p || !vis(n) || tagged[a]) return;
    tagged[a] = 1;
    // sz is the label's font size in units of 13px (the stage never draws under 9px)
    tags.push({ a: a, x: p.x * WS, y: (p.y + radius(n)) * WS + 0.1, z: p.z * WS, l: n.l, sz: sz });
  }
  // the selection is tagged first: on screen the earlier tag wins when two labels collide
  if (near) tag(sel, 1);
  G.nodes.forEach(function (n) {
    if (n.k === 'library' || n.k === 'instance') tag(n.a, n.via ? 0.7 : 1);
    else if (n.k === 'peer' && !n.via) tag(n.a, 0.85);
  });
  if (near) {
    var count = 0;
    (G.adj[sel] || []).forEach(function (x) { if (count++ < 60) tag(x.o, 0.85); });
  } else if (sc) {
    // name the edit under the handle, then the other controls edited in the window
    var curAddr = sc.cur ? (entryNode(sc.cur) || (sc.cur.lib + '.' + sc.cur.ctl)) : null;
    if (curAddr && !(G.by[curAddr] && vis(G.by[curAddr]) && POS[curAddr])) curAddr = sc.cur.lib + '.' + sc.cur.ctl;
    if (curAddr) tag(curAddr, 1);
    var shown = 0;
    G.nodes.forEach(function (n) { if (lit[n.a] && n.k === 'control' && shown++ < 40) tag(n.a, 0.85); });
  } else if (lens === 'blast' && lit) {
    tag(blastAddr, 1);
    var named = 0;
    G.nodes.forEach(function (n) { if (lit[n.a] && n.k !== 'claim' && named++ < 40) tag(n.a, 0.85); });
  } else if (lens === 'runtime') {
    (G.held['~'] || []).forEach(function (a) { tag(a, 0.85); });
  }
  var halos = [];
  function halo(a) { halos.push({ a: a, x: POS[a].x * WS, y: POS[a].y * WS, z: POS[a].z * WS, r: (radius(G.by[a]) * 1.9 + 0.1) * WS }); }
  if (near && POS[sel]) halo(sel);
  else if (curAddr && G.by[curAddr] && vis(G.by[curAddr]) && POS[curAddr]) halo(curAddr);   // the edit under the scrubber's handle

  return { arrs: arrs, lines: lines, tags: tags, halos: halos };
}
function push() {
  if (!host) return;
  var f = frame(), st = host.state;
  for (var k in f.arrs) st[k] = f.arrs[k];
  st.lines = f.lines;
  st.tags = f.tags;
  host.setState('halos', f.halos);
}

// ── selection + the detail card ─────────────────────────────────────────────
function pick(addr) {
  if (linking) {
    if (!addr || !G.by[linking.from]) linking = null;
    else if (G.by[addr] && addr !== linking.from) {
      linking.to = addr;
      addr = linking.from;   // stay on the from-node: its card now asks for the kind
    }
  }
  sel = (addr && G.by[addr]) ? addr : null;
  push();
  card(sel);
}
me.focus = function (addr) { pick(addr); return !!sel; };

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}

function card(addr) {
  var box = q('.atlas-card')[0];
  box.textContent = '';
  if (!addr) {
    box.appendChild(el('div', 'atlas-hint', 'Pick a node on the map, or search, to see what it is and what it touches.'));
    if (flash) { box.appendChild(el('div', 'c-say' + (flash.bad ? ' bad' : ''), flash.t)); flash = null; }
    return;
  }
  var n = G.by[addr];
  var head = el('div');
  head.appendChild(el('span', 'c-kind', n.k));
  head.appendChild(el('span', 'c-name', n.l));
  box.appendChild(head);
  box.appendChild(el('div', 'c-addr', addr));
  var body = el('div');
  box.appendChild(body);
  var fill = function (r) {
    if (sel !== addr) return;   // the user moved on
    var d = (r && r.detail) || {};
    var desc = d.desc || n.d || '';
    if (desc) body.appendChild(el('div', 'c-desc', desc));
    else if (n.nodesc) body.appendChild(el('div', 'c-warn', 'No description - agents and MCP cannot discover this.'));
    var facts = [];
    if (n.lang) facts.push(n.lang);
    if (d.returntype) facts.push('returns ' + d.returntype);
    if (d.lines) facts.push(d.lines + ' lines');
    if (n.s) facts.push(n.s.toLocaleString() + ' bytes');
    if (n.cmds) facts.push(n.cmds + ' commands');
    if (n.ctls) facts.push(n.ctls + ' controls');
    if (n.facets) facts.push('facets: ' + n.facets);
    if (n.claims) facts.push(n.claims + ' claims');
    if (n.tags) facts.push('tags: ' + n.tags);
    if (n.groups) facts.push('groups: ' + n.groups);
    if (n.lifecycle) facts.push(n.lifecycle);
    if (n.confidence) facts.push('confidence ' + n.confidence);
    if (n.origin) facts.push(n.origin);
    if (n.source) facts.push('source: ' + n.source);
    if (n.by) facts.push('from ' + n.by);
    if (n.rk) facts.push('live: ' + n.rk);
    if (n.masked) facts.push('value withheld');
    if (n.live) facts.push('loaded as ' + n.live);
    if (n.rel_from) facts.push('draws the link ' + n.rel_from + ' → ' + n.rel_to + ' (' + n.rel_kind + ')');
    if (isNotion(n)) body.appendChild(el('div', 'c-warn', 'A notion - inferred by the agent from other claims. It is not knowledge until you keep it.'));
    if (n.k === 'claim' && n.stale) body.appendChild(el('div', 'c-warn', 'Stale - the source this claim rests on has changed since it was filed.'));
    if (n.held === false) body.appendChild(el('div', 'c-warn', 'Not held - this claim was weighed against a belief of this domain and not kept.'));
    if (n.reasoning) body.appendChild(el('div', 'c-desc', n.reasoning));
    if (facts.length) body.appendChild(el('div', 'c-facts', facts.join(' · ')));
    if (n.via) body.appendChild(el('div', 'c-facts', 'Read from the atlas of ' + ((G.by['peer~' + n.via] || {}).l || n.via) + ' - its address there is ' + n.ra + '. It is looked at from here, not changed.'));
    if (n.k === 'peer' && !n.via) {
      body.appendChild(el('div', 'c-group', 'connection'));
      peerFacts(n).forEach(function (f) { body.appendChild(el('div', 'c-param', f[0] + ': ' + f[1])); });
    }
    if (d.params && d.params.length) {
      body.appendChild(el('div', 'c-group', 'parameters'));
      d.params.forEach(function (p) { body.appendChild(el('div', 'c-param', p.name + ': ' + (p.type || 'Any'))); });
    }
    if (!r || r.status !== 'ok') { body.appendChild(el('div', 'c-warn', (r && r.msg) || 'The detail could not be read.')); return; }
    acts(body, n, d);
    edgeGroups(body, r.out || [], OUT_WORD);
    edgeGroups(body, r['in'] || [], IN_WORD);
    if (d.head) {
      body.appendChild(el('div', 'c-group', 'source'));
      body.appendChild(el('pre', '', d.head + (d.lines && d.head.length >= 1200 ? '\n…' : '')));
    }
  };
  // a node read from a peer is not in this instance's graph: its card is built
  // from what the peer sent, and nothing about it is asked of this instance
  if (n.via) fill(remoteDetail(addr)); else send_node(addr, fill);
}
function remoteDetail(addr) {
  var out = [], inn = [];
  (G.adj[addr] || []).forEach(function (x) { var o = G.by[x.o]; (x.out ? out : inn).push({ a: x.o, k: x.e.k, l: o.l, nk: o.k }); });
  return { status: 'ok', node: G.by[addr], out: out, 'in': inn, detail: {} };
}
// a peer's connection facts, as the card's rows: [[what, value], ...]
function peerFacts(n) {
  var over = ['tcp', 'udp', 'relay'].filter(function (k) { return n[k]; });
  var rows = [['state', n.connected ? 'connected' : 'not connected'], ['transports', over.length ? over.join(', ') : 'none']];
  if (n.remote_address) rows.push(['on the wire', n.remote_address]);
  if (n.address) rows.push(['saved address', n.address + (n.port ? ' port ' + n.port : '')]);
  rows.push(['last contact', n.last_contact ? new Date(n.last_contact).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : 'none recorded']);
  if (n.keepalive) rows.push(['keepalive', 'yes']);
  if (n.key_source) rows.push(['key', n.key_source]);
  rows.push(['uuid', n.uuid]);
  var pg = PEERG[n.uuid];
  rows.push(['its atlas', pg ? pg.count + ' nodes loaded' : 'not loaded']);
  return rows;
}

function edgeGroups(body, list, words) {
  var by = {};
  list.forEach(function (x) { (by[x.k] = by[x.k] || []).push(x); });
  var order = ['calls', 'mounts', 'uses', 'fires', 'plugs', 'source', 'about', 'contradicts', 'corroborates', 'relates', 'parent', 'mentions', 'contains'];
  Object.keys(by).sort().forEach(function (k) { if (order.indexOf(k) < 0) order.splice(order.length - 1, 0, k); });   // a kind a provider or a drawn link introduced
  order.forEach(function (k) {
    var xs = by[k];
    if (!xs || !xs.length) return;
    body.appendChild(el('div', 'c-group', (words[k] || k) + ' (' + xs.length + ')'));
    xs.slice(0, 60).forEach(function (x) {
      var row = el('div', 'c-edge', (x.nk === 'claim' || x.nk === 'plan') ? (x.l || x.a) : x.a);
      row.appendChild(el('span', 'c-ek', x.nk || ''));
      row.addEventListener('click', function () { pick(x.a); });
      body.appendChild(row);
    });
    if (xs.length > 60) body.appendChild(el('div', 'c-more', '+ ' + (xs.length - 60) + ' more'));
  });
}

// ── refining from the card ──────────────────────────────────────────────────
// Every gesture is ONE call to a command that already exists and journals its
// own write (dev.code.set_*_meta / set_tags / patch_control_facet,
// agent.archivist.remember / adjudicate / reverify / connect,
// agent.plan.add_item). The atlas writes nothing itself: it calls, reindexes,
// and reads the graph again. me.call is the one door, so a harness can swap it.
me.call = function (lib, ctl, cmd, args, cb) { invokeCommand(lib, ctl, cmd, args, cb); };

function answer(r) {   // {ok, d: the command's own answer, msg: why not}
  var d = (r && r.data && typeof r.data === 'object') ? r.data : (r || {});
  var ok = !!r && r.status === 'ok' && d.status !== 'err';
  return { ok: ok, d: d, msg: ok ? '' : ((d && d.msg) || (r && r.msg) || 'no answer') };
}
function tagsOf(n) { return String((n && n.tags) || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean); }
function isNotion(n) { return !!n && n.k === 'claim' && n.held !== false && tagsOf(n).indexOf('inferred') >= 0; }

// claim~<fnv-1a 64 of "home|claim">: the address the agent's provider gives a claim
function fnv(s) {
  var h = BigInt('0xcbf29ce484222325'), p = BigInt('0x100000001b3'), m = BigInt('0xffffffffffffffff');
  var b = new TextEncoder().encode(s);
  for (var i = 0; i < b.length; i++) { h = ((h ^ BigInt(b[i])) * p) & m; }
  var x = h.toString(16);
  while (x.length < 16) x = '0' + x;
  return x;
}
function claimAddr(home, text) { return 'claim~' + fnv(home + '|' + String(text).trim()); }

// what a set_* command is told: a library, a control, or a command
function target(n) {
  if (n.k === 'library') return { lib: n.a, ctl: '', cmd: '' };
  if (n.k === 'control') return { lib: n.lib, ctl: n.ctl || n.l, cmd: '' };
  return { lib: n.lib, ctl: n.ctl, cmd: n.a.slice((n.lib + '.' + n.ctl + '.').length) };
}
// the memory domain a relation about n is filed on: its control, or its
// library's own control. The plan board holds work, not claims.
function homeOf(n) {
  if (!n) return null;
  var lib = n.k === 'library' ? n.a : n.lib;
  var ctl = n.k === 'library' ? n.a : (n.ctl || lib);
  var h = G.by[lib + '.' + ctl];
  if (!h || h.k !== 'control' || (lib === 'kb' && ctl === 'plan')) return null;
  return { lib: lib, ctl: ctl };
}

// rebuild the map after a gesture: reindex (which also drops the cached
// provider answers), read the graph again, redraw, and show the card again.
function reload(lib, done) {
  send_index(lib || '', function () {
    load(function () {
      if (sel && !G.by[sel]) sel = null;
      if (listMode) outline();
      push();
      if (done) done(); else card(sel);
    });
  });
}

function btn(label, title, fn) {
  var b = el('button', 'c-btn', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', function () { fn(b); });
  return b;
}
function field(tag, rows, value, hint) {
  var f = el(tag, 'c-in');
  if (rows) f.rows = rows;
  f.value = value || '';
  if (hint) f.placeholder = hint;
  return f;
}

function acts(body, n, d) {
  if (n.via || n.k === 'peer') { peerActs(body, n); return; }   // a peer, and what is read from one, is looked at, not refined
  if (n.k === 'instance' || n.k === 'runtime') return;   // a live fact is read, not refined
  var row = el('div', 'c-acts'), pane = el('div', 'c-form'), say = el('div', 'c-say');
  var c = {
    n: n, d: d,
    tell: function (t, bad) {
      say.textContent = t || ''; say.className = 'c-say' + (bad ? ' bad' : '');
      // a long card scrolls: bring the answer to a gesture into view (deferred - the card may still be building)
      if (t) setTimeout(function () { if (say.isConnected && say.scrollIntoView) say.scrollIntoView({ block: 'nearest' }); }, 0);
    },
    open: function () {
      pane.textContent = ''; c.tell('');
      // the form is filled by the caller after this returns, sometimes after a read: show it when content arrives
      if (!pane._watch && typeof MutationObserver === 'function') {
        pane._watch = new MutationObserver(function () {
          if (pane.isConnected && pane.firstChild && pane.scrollIntoView) pane.scrollIntoView({ block: 'nearest' });
        });
        pane._watch.observe(pane, { childList: true });
      }
      return pane;
    }
  };
  if (n.k === 'library' || n.k === 'control' || n.k === 'command') {
    row.appendChild(btn('edit description', 'Change what this says it is (journaled)', function () { editDesc(c); }));
    row.appendChild(btn('edit tags', 'Replace its categorization tags', function () { editTags(c); }));
  }
  if (n.k === 'claim' && n.held !== false) {
    if (n.stale) {
      row.appendChild(btn('still true', 'Restate this claim as still true: it gains confidence. The stale mark stays until its source is re-verified.', function (b) { confirmClaim(c, b); }));
      row.appendChild(btn('re-verify', 'Run the curator on the next stale claim (one model call). It works through stale claims in its own order, so this one may not be the first.', function (b) { reverify(c, b); }));
    }
    row.appendChild(btn('correct', 'State what is actually true; it is weighed against this domain\'s beliefs', function () { correctClaim(c); }));
    if (isNotion(n) || tagsOf(n).indexOf('unreviewed') >= 0)
      row.appendChild(btn('keep', 'Mark this as reviewed: it stops being a notion', function (b) { facetEdit(c, 'keep', b); }));
    row.appendChild(btn('forget', 'Remove this claim from its domain (journaled - the history keeps it)', function (b) {
      if (b.textContent !== 'really forget?') { b.textContent = 'really forget?'; return; }
      facetEdit(c, 'forget', b);
    }));
  }
  row.appendChild(btn('link to…', 'Draw a link from this node to another one', function () {
    linking = { from: n.a, to: null, kind: 'relates' };
    linkForm(c);
  }));
  if (POS[n.a]) row.appendChild(btn(pins[n.a] ? 'move pin' : 'pin', 'Keep this node at a position you choose. Pins are part of a saved view.', function () { pinForm(c); }));
  if (pins[n.a]) row.appendChild(btn('unpin', 'Let the layout place this node again', function () {
    me.unpin(n.a);
    flash = { a: n.a, t: 'Unpinned - the layout places it again.' };
    card(sel);
  }));
  row.appendChild(btn('file work', 'Put a plan item on the board about this node', function () { fileWork(c); }));
  row.appendChild(btn('what follows?', 'Ask what follows from what the instance holds around this node (one model call). The answer is a notion until you keep it.', function (b) { whatFollows(c, b); }));
  body.appendChild(row);
  body.appendChild(pane);
  body.appendChild(say);
  if (linking && linking.from === n.a) linkForm(c);
  if (flash && flash.a === n.a) { c.tell(flash.t, flash.bad); flash = null; }
}

// description: dev.code.set_library_meta / set_control_meta / set_command_meta
function editDesc(c) {
  var n = c.n, t = target(n), pane = c.open();
  var known = n.k === 'command' ? (c.d.desc !== undefined || !n.d) : !!c.d.full;
  var cur = c.d.desc || (known ? '' : (n.d || ''));
  if (!known && cur.length >= 400) {
    c.tell('The full description could not be read, and the map only holds its first 400 characters - not offering a clipped text for editing.', true);
    return;
  }
  var ta = field('textarea', 5, cur, 'What is this, in a sentence or two? Agents and MCP find it by this text.');
  var why = n.k === 'command' ? field('input', 0, '', 'why (kept in the journal)') : null;
  pane.appendChild(ta);
  if (why) pane.appendChild(why);
  pane.appendChild(btn('save description', '', function (b) {
    var v = ta.value.trim();
    if (!v) { c.tell('An empty description is not saved - the command leaves a blank value untouched.', true); return; }
    b.disabled = true;
    var done = function (r) {
      var a = answer(r);
      if (!a.ok) { b.disabled = false; c.tell('Not saved: ' + a.msg, true); return; }
      flash = { a: n.a, t: 'Description saved.' };
      reload(t.lib);
    };
    if (n.k === 'library') me.call('dev', 'code', 'set_library_meta', { lib: t.lib, desc: v, groups: '' }, done);
    else if (n.k === 'control') me.call('dev', 'code', 'set_control_meta', { lib: t.lib, ctl: t.ctl, desc: v, groups: '' }, done);
    else me.call('dev', 'code', 'set_command_meta', { lib: t.lib, ctl: t.ctl, cmd: t.cmd, desc: v, groups: '',
      label: (why.value.trim() || 'Description edited by hand from the atlas detail card'), author: '', nn_sessionid: '' }, done);
  }));
}

// tags: dev.code.set_tags (an explicit replace; empty clears)
function editTags(c) {
  var n = c.n, t = target(n), pane = c.open();
  var cur = c.d.tags || n.tags || '';
  var inp = field('input', 0, cur, 'comma-separated tags');
  pane.appendChild(inp);
  pane.appendChild(el('div', 'c-more', 'Saving replaces the tags; an empty box clears them.' + (n.k === 'command' && !cur ? ' The map does not show a command\'s current tags.' : '')));
  pane.appendChild(btn('save tags', '', function (b) {
    b.disabled = true;
    var tags = inp.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean).join(',');
    me.call('dev', 'code', 'set_tags', { lib: t.lib, ctl: t.ctl, cmd: t.cmd, tags: tags, author: '', nn_sessionid: '' }, function (r) {
      var a = answer(r);
      if (!a.ok) { b.disabled = false; c.tell('Not saved: ' + a.msg, true); return; }
      flash = { a: n.a, t: tags ? 'Tags saved.' : 'Tags cleared.' };
      reload(t.lib);
    });
  }));
}

// the whole claim behind a claim node (the node holds a clipped text):
// agent.memorypane.claims, matched by the node's address
function fullClaim(c, then) {
  var n = c.n, home = n.lib + '.' + n.ctl;
  me.call('agent', 'memorypane', 'claims', { lib: n.lib, ctl: n.ctl }, function (r) {
    var a = answer(r), hit = null;
    if (a.ok) (a.d.claims || []).forEach(function (e) {
      if (!hit && !e.superseded && claimAddr(home, e.claim) === n.a) hit = e;
    });
    if (!hit) { c.tell(a.ok ? 'This claim is no longer held by ' + home + ' - reindex the map.' : 'The claim could not be read: ' + a.msg, true); return; }
    then(hit);
  });
}
function verdict(d) {
  var t = d.action || 'weighed';
  if (d.before && d.after) t += ' (' + d.before + ' → ' + d.after + ')';
  if (d.reasoning) t += ' - ' + d.reasoning;
  return t;
}

// still true: agent.archivist.adjudicate of the same words (an exact restatement corroborates)
function confirmClaim(c, b) {
  var n = c.n;
  b.disabled = true;
  fullClaim(c, function (e) {
    me.call('agent', 'archivist', 'adjudicate', { lib: n.lib, domain: n.ctl,
      entry: { claim: e.claim, tags: e.tags || '', confidence: e.confidence || 'medium' }, author: 'atlas' }, function (r) {
      var a = answer(r);
      if (!a.ok) { b.disabled = false; c.tell('Not recorded: ' + a.msg, true); return; }
      flash = { a: n.a, t: 'Restated as still true: ' + verdict(a.d) + '. The stale mark stays until its source is re-verified.' };
      reload(n.lib);
    });
  });
}

// re-verify: agent.archivist.reverify - the curator's own act, one stale claim per call
function reverify(c, b) {
  var n = c.n;
  b.disabled = true;
  c.tell('The curator is re-reading the source of the next stale claim…');
  me.call('agent', 'archivist', 'reverify', { limit: 1 }, function (r) {
    var a = answer(r);
    if (!a.ok) { b.disabled = false; c.tell('Not re-verified: ' + a.msg, true); return; }
    var d = a.d;
    var what = (d.confirmed || 0) + ' confirmed, ' + (d.amended || 0) + ' amended, ' + (d.retired || 0) + ' retired' + (d.unparseable ? ', ' + d.unparseable + ' unreadable' : '');
    reload(n.lib, function () {
      var now = G.by[n.a];
      flash = { a: now ? n.a : null, t: 'The curator handled ' + (d.spent || 0) + ' stale claim: ' + what + '. ' +
        (!now ? 'This claim was replaced or retired.' : now.stale ? 'This claim is still stale - the curator took another one first.' : 'This claim is no longer stale.') };
      card(sel);
    });
  });
}

// correct: agent.archivist.adjudicate of the corrected words
function correctClaim(c) {
  var n = c.n, pane = c.open(), home = n.lib + '.' + n.ctl;
  fullClaim(c, function (e) {
    var ta = field('textarea', 5, e.claim, 'What is actually true?');
    pane.appendChild(ta);
    pane.appendChild(el('div', 'c-more', 'The corrected claim is weighed against what ' + home + ' already holds: it may contradict this one, corroborate another, or be filed as new.'));
    pane.appendChild(btn('file the correction', '', function (b) {
      var v = ta.value.trim();
      if (!v || v === String(e.claim).trim()) { c.tell('Change the text first - the same words are a confirmation, not a correction.', true); return; }
      b.disabled = true;
      var tags = tagsOf(e).filter(function (t) { return t !== 'inferred'; }).join(',');
      me.call('agent', 'archivist', 'adjudicate', { lib: n.lib, domain: n.ctl,
        entry: { claim: v, tags: tags, confidence: 'medium' }, author: 'atlas' }, function (r) {
        var a = answer(r);
        if (!a.ok) { b.disabled = false; c.tell('Not filed: ' + a.msg, true); return; }
        var fresh = claimAddr(home, v);
        reload(n.lib, function () {
          var to = G.by[fresh] ? fresh : (G.by[n.a] ? n.a : null);
          flash = { a: to, t: 'Correction ' + verdict(a.d) + '.' };
          pick(to);
        });
      });
    }));
  });
}

// keep / forget: dev.code.patch_control_facet on the domain's memory facet -
// the same journaled rewrite the agent app's memory audit makes.
function facetEdit(c, mode, b) {
  var n = c.n, home = n.lib + '.' + n.ctl;
  b.disabled = true;
  function no(t) { b.disabled = false; c.tell(t, true); }
  me.call('dev', 'code', 'read_control_facet', { lib: n.lib, ctl: n.ctl, facet: 'memory' }, function (r) {
    var a = answer(r);
    if (!a.ok) { no('The memory of ' + home + ' could not be read: ' + a.msg); return; }
    var src = a.d.source || '', list = null;
    try { list = JSON.parse(src || '[]'); } catch (x) { list = null; }
    if (!Array.isArray(list)) { no('The memory of ' + home + ' is not a list of claims - not touching it.'); return; }
    var at = -1;
    list.forEach(function (e, i) { if (at < 0 && e && typeof e.claim === 'string' && claimAddr(home, e.claim) === n.a) at = i; });
    if (at < 0) { no('This claim is held in the instance\'s overlay for ' + home + ', not in its memory facet, so it cannot be changed from here.'); return; }
    if (/\{\s*"end"\s*:\s*true\s*\}\s*\]\s*$/.test(src)) { no(home + ' ships its memory one claim per line (the format promote writes); it is not rewritten from here.'); return; }
    var head = String(list[at].claim).slice(0, 50), next, label;
    if (mode === 'forget') {
      next = list.filter(function (e, i) { return i !== at; });
      label = 'memory: forget - ' + head;
    } else {
      next = list.map(function (e, i) {
        if (i !== at) return e;
        var o = {}, k;
        for (k in e) o[k] = e[k];
        o.tags = String(e.tags || '').split(',').map(function (t) { return t.trim(); })
          .filter(function (t) { return t && t !== 'inferred' && t !== 'unreviewed'; }).join(',');
        return o;
      });
      label = 'memory: reviewed - ' + head;
    }
    me.call('dev', 'code', 'patch_control_facet', { lib: n.lib, ctl: n.ctl, facet: 'memory', old_snippet: '',
      new_snippet: JSON.stringify(next, null, 2) + '\n', base: a.d.hash || '', label: label, author: '', nn_sessionid: '' }, function (r2) {
      var a2 = answer(r2);
      if (!a2.ok) { no('Not saved: ' + a2.msg + (a2.msg === 'stale_base' ? ' - the memory changed meanwhile; try again.' : '')); return; }
      flash = { a: mode === 'forget' ? null : n.a, t: mode === 'forget' ? 'Forgotten: ' + head + '…' : 'Kept - no longer a notion.' };
      reload(n.lib, function () { pick(mode === 'forget' ? null : n.a); });
    });
  });
}

// link: agent.archivist.remember of a relation claim carrying rel {from, to, kind}.
// The agent's atlas provider turns rel into the edge, so the link is in the
// graph for as long as the claim is held.
function linkForm(c) {
  var n = c.n, pane = c.open();
  if (!linking.to) {
    pane.appendChild(el('div', 'c-desc', 'Linking from ' + n.a + '. Now pick the other node - on the map, in the outline, in the search results, or in a row below.'));
  } else {
    var t = G.by[linking.to];
    pane.appendChild(el('div', 'c-desc', n.a + '  →  ' + (t.k === 'claim' || t.k === 'plan' ? t.l : t.a)));
    var pickKind = el('select', 'c-in');
    LINK_KINDS.forEach(function (k) {
      var o = el('option', '', OUT_WORD[k] || k);
      o.value = k;
      pickKind.appendChild(o);
    });
    pickKind.value = linking.kind;
    pickKind.addEventListener('change', function () { linking.kind = pickKind.value; });
    var why = field('input', 0, '', 'a note on why (optional)');
    pane.appendChild(pickKind);
    pane.appendChild(why);
    pane.appendChild(btn('draw link', '', function (b) { drawLink(c, b, why.value.trim()); }));
  }
  pane.appendChild(btn('cancel', '', function () { linking = null; c.open(); }));
}
function drawLink(c, b, why) {
  var f = G.by[linking.from], t = G.by[linking.to], kind = linking.kind || 'relates';
  var home = homeOf(f) || homeOf(t);
  if (!home) { c.tell('Neither end has a memory domain this link can be filed on (the plan board holds work, not claims).', true); return; }
  var entry = { claim: f.a + ' ' + (OUT_WORD[kind] || kind) + ' ' + t.a + (why ? ' - ' + why : ''),
    tags: 'relation,atlas', confidence: 'medium', rel: { from: f.a, to: t.a, kind: kind } };
  if (why) entry.detail = why;
  b.disabled = true;
  me.call('agent', 'archivist', 'remember', { lib: home.lib, domain: home.ctl, entry: entry, author: 'atlas' }, function (r) {
    var a = answer(r);
    if (!a.ok) { b.disabled = false; c.tell('The link was not drawn: ' + a.msg, true); return; }
    linking = null;
    flash = { a: f.a, t: 'Link drawn: filed as a relation claim on ' + home.lib + '.' + home.ctl +
      (a.d.routed === 'overlay' ? ' (in this instance\'s overlay until promoted).' : '.') };
    reload(home.lib);
  });
}

// file work: agent.plan.add_item, with the node's address in the detail
function fileWork(c) {
  var n = c.n, pane = c.open();
  var held = (n.k === 'claim' || n.k === 'plan');
  var ta = field('textarea', 3, '', 'What should be done? One sentence - it becomes the plan item.');
  var more = field('textarea', 2, '', 'detail (optional)');
  pane.appendChild(ta);
  pane.appendChild(more);
  pane.appendChild(btn('file as proposed', 'It lands on the plan board as proposed; accepting it is a separate act', function (b) {
    var claim = ta.value.trim();
    if (!claim) { c.tell('Say what should be done first.', true); return; }
    var detail = (more.value.trim() ? more.value.trim() + '\n' : '') + 'Filed from the atlas map about the ' + n.k + ' ' +
      (held ? '"' + n.l + '" (' + n.a + ', held on ' + n.lib + '.' + n.ctl + ')' : n.a) + '.';
    b.disabled = true;
    me.call('agent', 'plan', 'add_item', { claim: claim, detail: detail, parent: '', nn_sessionid: '' }, function (r) {
      var a = answer(r);
      if (!a.ok) { b.disabled = false; c.tell('Not filed: ' + a.msg, true); return; }
      flash = { a: n.a, t: 'Filed on the plan board as proposed: ' + claim };
      reload('kb');
    });
  }));
}

// what follows: agent.archivist.connect. Its product is a notion on kb.notions
// (tagged inferred) - drawn as a ghost until kept or forgotten.
function whatFollows(c, b) {
  var n = c.n;
  var subject = ((n.k === 'claim' || n.k === 'plan') ? (n.d || n.l) : (n.a.replace(/[.#!\/~_-]+/g, ' ') + ' ' + (n.d || ''))).slice(0, 300);
  if (!G.by['kb.notions']) {
    // connect files its answer on kb.notions and reports success even when that
    // domain is missing, so without it the answer would be lost unseen.
    var pane = c.open();
    pane.appendChild(el('div', 'c-desc', 'This instance has no kb.notions domain - the place an answer is kept as a notion. Without it the answer would be lost.'));
    pane.appendChild(btn('create kb.notions', 'A new, empty memory domain (dev.code.create_control, journaled)', function (b2) {
      b2.disabled = true;
      me.call('dev', 'code', 'create_control', { lib: 'kb', name: 'notions',
        desc: 'Notions: inferences the agent drew from its own claims (agent.archivist.connect). Not knowledge until the owner keeps them.',
        author: '', nn_sessionid: '' }, function (r) {
        var a = answer(r);
        if (!a.ok) { b2.disabled = false; c.tell('Not created: ' + a.msg, true); return; }
        flash = { a: n.a, t: 'kb.notions created - ask again.' };
        reload('kb');
      });
    }));
    return;
  }
  b.disabled = true;
  c.tell('Asking what follows from what the instance holds around this…');
  me.call('agent', 'archivist', 'connect', { subject: subject }, function (r) {
    b.disabled = false;
    var a = answer(r);
    if (!a.ok) { c.tell('No answer: ' + a.msg, true); return; }
    if (!a.d.notion) { c.tell(a.d.skipped || (a.d.unparseable ? 'The answer could not be read.' : 'Nothing follows.')); return; }
    var ghost = claimAddr('kb.notions', a.d.notion);
    reload('kb', function () {
      if (G.by[ghost]) {
        if (!kindsOn.claim) me.setKind('claim', true);
        flash = { a: ghost, t: 'This is what follows - a notion, not knowledge. Keep it or forget it.' };
        pick(ghost);
      } else {
        flash = { a: sel, t: 'A notion came back but was not added as new (it was weighed against the notions already held): ' + a.d.notion };
        card(sel);
      }
    });
  });
}

// ── search ──────────────────────────────────────────────────────────────────
function search(text) {
  var box = q('.atlas-results')[0];
  box.textContent = '';
  var t = (text || '').trim().toLowerCase();
  if (!t) { box.hidden = true; return; }
  box.hidden = false;
  var hits = [];
  // every word must be found (in the address, the label or the description), in any order
  var words = t.split(/\s+/);
  for (var i = 0; i < G.nodes.length; i++) {
    var n = G.nodes[i];
    if (n.k === 'instance') continue;
    var name = (n.a + ' ' + (n.l || '')).toLowerCase(), all = name + ' ' + (n.d || '').toLowerCase();
    var inName = true, inAll = true;
    for (var w = 0; w < words.length; w++) {
      if (name.indexOf(words[w]) < 0) inName = false;
      if (all.indexOf(words[w]) < 0) { inAll = false; break; }
    }
    if (!inAll) continue;
    hits.push({ n: n, rank: (String(n.l || '').toLowerCase() === t ? 0 : inName ? 1 : 2) });
  }
  hits.sort(function (x, y) { return x.rank - y.rank || x.n.a.length - y.n.a.length; });
  if (!hits.length) { box.appendChild(el('div', 'res-none', 'Nothing matches.')); return; }
  hits.slice(0, 50).forEach(function (h) {
    var row = el('div', 'res');
    row.appendChild(el('span', 'res-kind', h.n.k));
    row.appendChild(document.createTextNode((h.n.k === 'claim' || h.n.k === 'plan') ? h.n.l : h.n.a));
    row.title = h.n.d || h.n.a;
    row.addEventListener('click', function () {
      if (!kindsOn[h.n.k]) me.setKind(h.n.k, true);
      pick(h.n.a);
    });
    box.appendChild(row);
  });
  if (hits.length > 50) box.appendChild(el('div', 'res-none', '+ ' + (hits.length - 50) + ' more - narrow the search'));
}

// ── filters ─────────────────────────────────────────────────────────────────
function refresh() {
  layout();
  if (listMode) outline();
  push();
}
me.setKind = function (kind, on) {
  kindsOn[kind] = !!on;
  if (kind === 'timer') kindsOn.event = !!on;
  q('input[data-kind="' + kind + '"]').prop('checked', !!on);
  if (sel && !vis(G.by[sel])) { sel = null; card(null); }
  refresh();
};
me.setEdge = function (kind, on) {
  (EGROUP[kind] || [kind]).forEach(function (k) { edgesOn[k] = !!on; });
  q('input[data-edge="' + kind + '"]').prop('checked', !!on);
  push();
};
me.setGaps = function (on) {
  if (on) { me.lens('gaps'); return; }
  gaps = false;
  syncLens();
  push();
};

// ── lenses ──────────────────────────────────────────────────────────────────
function syncLens() {
  q('input[data-lens="gaps"]').prop('checked', gaps);
  q('.atlas-lens').prop('value', gaps ? 'gaps' : lens);
}
me.lensState = function () {
  var lit = litSet(), n = 0;
  if (lit) for (var a in lit) n++;
  return { lens: gaps ? 'gaps' : lens, addr: lens === 'blast' ? blastAddr : null, lit: lit ? n : null };
};
me.blast = function (addr) { return G.by[addr] ? Object.keys(blastSet(addr)) : []; };
// me.lens(name[, addr]): structure | knowledge | intent | runtime | blast | gaps.
// blast needs a node: addr, else the selected node, else the last blast node.
// Returns the lens state, or false for an unknown lens or a blast with no node.
me.lens = function (name, addr) {
  name = String(name || 'structure').toLowerCase();
  if (name === 'blast') {
    var a = addr || sel || blastAddr;
    if (!a || !G.by[a]) { syncLens(); note('Blast radius needs a node: pick one first, then choose the lens.'); return false; }
    lens = 'blast'; blastAddr = a; gaps = false;
    sel = null;   // a selection would dim the radius down to its own neighbours
  } else if (name === 'gaps') {
    lens = 'structure'; blastAddr = null; gaps = true;
  } else if (name === 'structure' || LENS[name]) {
    lens = name; blastAddr = null; gaps = false;
  } else { syncLens(); return false; }
  note('');
  syncLens();
  if (scrubT !== null) { stopPlay(); scrubT = null; syncScrub(); }   // choosing a lens hands the lighting back to it
  if (sel && !vis(G.by[sel])) sel = null;
  refresh();
  var st = me.lensState();
  if (lens === 'blast') {
    flash = { a: null, t: 'Blast radius of ' + blastAddr + ': ' + (st.lit - 1) + ' other nodes mount, call or use it, or hold a claim that rests on it. Pick one to see how.' };
    card(null);
  } else if (!sel) card(null);
  return st;
};

// ── the time scrubber's api ─────────────────────────────────────────────────
me.scrubState = function () {
  var sc = scrubInfo();
  return { on: !!sc, t: scrubT, window: scrubWin, playing: !!playing,
    loaded: !!H, entries: H ? H.entries.length : 0, from: H ? H.from : null, to: H ? H.to : null, truncated: !!(H && H.truncated),
    lit: sc ? Object.keys(sc.lit).sort() : [], count: sc ? sc.count : 0, entry: sc ? sc.cur : null, label: sc ? scrubText(sc) : '' };
};
// read the patch journals (the scrubber's one fetch; the graph is not reloaded)
me.history = function (lib, since, limit, cb) {
  send_history(lib || '', since || 0, limit || 0, function (r) {
    if (!r || r.status !== 'ok') {
      note('The edit history could not be read: ' + ((r && r.msg) || 'no answer'));
      if (cb) cb(false);
      return;
    }
    var es = r.entries || [];
    H = { entries: es, from: es.length ? es[0].time : null, to: es.length ? es[es.length - 1].time : null, truncated: !!r.truncated, lib: r.lib || '' };
    if (scrubT !== null) {
      if (es.length) me.scrub(scrubT); else me.scrub(null);
    } else syncScrub();
    if (cb) cb(me.scrubState());
  });
};
// me.scrub(t): put the handle at time t (epoch ms, clamped to the loaded span);
// me.scrub(null) switches the scrubber off. Returns the scrubber state, or
// false when no history is loaded or t is not a time.
me.scrub = function (t) {
  if (t === null || t === undefined || t === false) {
    stopPlay();
    scrubT = null;
    syncScrub();
    push();
    return me.scrubState();
  }
  if (!H || !H.entries.length) { note('No edit history is loaded - tick "replay edits" first.'); return false; }
  t = Number(t);
  if (!isFinite(t)) return false;
  scrubT = Math.max(H.from, Math.min(H.to, t));
  note('');
  if (sel) { sel = null; card(null); }   // a selection would dim the replay down to its own neighbours
  push();
  syncScrub();
  return me.scrubState();
};
me.scrubWindow = function (ms) {
  ms = Number(ms);
  scrubWin = (isFinite(ms) && ms > 0) ? ms : 0;
  if (scrubT !== null) push();
  syncScrub();
  return me.scrubState();
};
// step the handle from entry to entry, one every ms (default 700), to the end
me.play = function (ms) {
  stopPlay();
  if (!H || !H.entries.length) return false;
  if (scrubT === null || scrubT >= H.to) me.scrub(H.from);
  playing = setInterval(function () {
    var next = null;
    for (var i = 0; i < H.entries.length; i++) if (H.entries[i].time > scrubT) { next = H.entries[i].time; break; }
    if (next === null) { stopPlay(); syncScrub(); return; }
    me.scrub(next);
  }, ms > 0 ? ms : 700);
  syncScrub();
  return true;
};
me.stop = function () { stopPlay(); syncScrub(); return me.scrubState(); };

// ── pins: a pinned node keeps the position it was given, and what it contains
// moves with it. Pins are part of a saved view; nothing is written to the store.
function applyPins() {
  var rank = { instance: 0, library: 1, control: 2 };
  function rk(a) { var r = rank[G.by[a].k]; return r === undefined ? 3 : r; }
  Object.keys(pins).filter(function (a) { return G.by[a] && POS[a]; }).sort(function (a, b) {
    return rk(a) - rk(b) || (a < b ? -1 : a > b ? 1 : 0);   // containers first: a part's own pin wins
  }).forEach(function (a) {
    var p = pins[a], o = POS[a], dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, seen = {};
    (function move(x) {
      (G.kids[x] || []).concat((G.held || {})[x] || [], (G.ring || {})[x] || [], G.by[x + '~~'] ? [x + '~~'] : []).forEach(function (k) {
        if (seen[k]) return;
        seen[k] = 1;
        if (POS[k]) POS[k] = { x: POS[k].x + dx, y: POS[k].y + dy, z: POS[k].z + dz };
        move(k);
      });
    })(a);
    POS[a] = { x: p.x, y: p.y, z: p.z };
  });
}
function num3(p) {
  if (!p || typeof p !== 'object') return null;
  var x = Number(p.x), y = Number(p.y), z = Number(p.z);
  return (isFinite(x) && isFinite(y) && isFinite(z)) ? { x: x, y: y, z: z } : null;
}
// me.pin(addr[, pos]): keep a node at pos {x, y, z} (default: where it is now).
// Returns the pinned position, or false for an unknown node or a bad position.
me.pin = function (addr, pos) {
  if (!G.by[addr]) return false;
  var p = num3((pos === undefined || pos === null) ? POS[addr] : pos);
  if (!p) return false;
  pins[addr] = p;
  refresh();
  return { x: p.x, y: p.y, z: p.z };
};
// me.unpin(addr) hands one node back to the layout; me.unpin() all of them
me.unpin = function (addr) {
  if (addr === undefined || addr === null) {
    var n = Object.keys(pins).length;
    pins = {};
    refresh();
    return n;
  }
  if (!pins[addr]) return false;
  delete pins[addr];
  refresh();
  return true;
};
me.pins = function () { return JSON.parse(JSON.stringify(pins)); };
me.position = function (addr) { var p = POS[addr]; return p ? { x: p.x, y: p.y, z: p.z } : null; };

// the card's pin gesture: three numbers, prefilled with where the node is
function pinForm(c) {
  var n = c.n, pane = c.open(), p = pins[n.a] || POS[n.a];
  function r2(v) { return String(Math.round(v * 100) / 100); }
  var fx = field('input', 0, r2(p.x), 'x'), fy = field('input', 0, r2(p.y), 'y (height)'), fz = field('input', 0, r2(p.z), 'z');
  pane.appendChild(el('div', 'c-more', 'Where this node sits: x and z across the floor, y is the height. What it contains moves with it.'));
  pane.appendChild(fx);
  pane.appendChild(fy);
  pane.appendChild(fz);
  pane.appendChild(btn('pin here', '', function () {
    var vals = [fx.value, fy.value, fz.value].map(function (v) { return String(v).trim(); });
    if (vals.some(function (v) { return v === '' || !isFinite(Number(v)); })) { c.tell('A position is three numbers.', true); return; }
    me.pin(n.a, { x: Number(vals[0]), y: Number(vals[1]), z: Number(vals[2]) });
    flash = { a: n.a, t: 'Pinned. Save the view to keep the pin.' };
    card(sel);
  }));
}

// ── saved views: the lens, filters, selection, search text, pins and scrubber
// position, kept on this instance through send_view (records in the runtime
// library - never in a tracked library).
var HAS = Object.prototype.hasOwnProperty;
function camera() {
  try { return (host && typeof host.getCamera === 'function') ? (host.getCamera() || null) : null; } catch (e) { return null; }
}
me.viewState = function () {
  var k = {}, e = {}, a;
  for (a in kindsOn) k[a] = !!kindsOn[a];
  for (a in edgesOn) e[a] = !!edgesOn[a];
  return { v: 1, lens: lens, blast: lens === 'blast' ? blastAddr : null, gaps: !!gaps, kindsOn: k, edgesOn: e,
    selection: sel, search: String(q('.atlas-search').prop('value') || ''), pins: me.pins(),
    scrub: { on: scrubT !== null, t: scrubT, window: scrubWin }, camera: camera() };
};
me.viewName = function () { return viewName; };
function syncFilters() {
  var k;
  for (k in kindsOn) q('input[data-kind="' + k + '"]').prop('checked', !!kindsOn[k]);
  ['calls', 'mounts', 'uses'].forEach(function (x) { q('input[data-edge="' + x + '"]').prop('checked', !!edgesOn[x]); });
  for (k in EGROUP) q('input[data-edge="' + k + '"]').prop('checked', EGROUP[k].every(function (x) { return !!edgesOn[x]; }));
}
// me.applyView(view[, done]): show a view (as me.viewState() returns it) over
// the graph that is already loaded. Nothing is fetched, except the edit
// history when the view was saved with the time scrubber on.
me.applyView = function (v, done) {
  if (!v || typeof v !== 'object') return false;
  var k;
  if (v.kindsOn) for (k in v.kindsOn) if (HAS.call(TPL, k)) kindsOn[k] = !!v.kindsOn[k];
  if (v.edgesOn) { edgesOn = {}; for (k in v.edgesOn) edgesOn[k] = !!v.edgesOn[k]; }
  gaps = !!v.gaps;
  lens = (!gaps && HAS.call(LENS, String(v.lens))) ? v.lens : 'structure';
  blastAddr = (lens === 'blast' && v.blast && G.by[v.blast]) ? v.blast : null;
  if (lens === 'blast' && !blastAddr) lens = 'structure';
  pins = {};
  if (v.pins) for (k in v.pins) { var p = num3(v.pins[k]); if (p) pins[k] = p; }
  stopPlay();
  scrubT = null;
  var s = v.scrub || {};
  if (s.window !== undefined && s.window !== null && isFinite(Number(s.window))) scrubWin = Math.max(0, Number(s.window));
  syncFilters();
  syncLens();
  var text = String(v.search || '');
  q('.atlas-search').prop('value', text);
  search(text);
  layout();
  sel = (v.selection && G.by[v.selection] && vis(G.by[v.selection])) ? v.selection : null;
  if (listMode) outline();
  push();
  card(sel);
  syncScrub();
  if (v.camera && host && typeof host.setCamera === 'function') { try { host.setCamera(v.camera); } catch (e) {} }
  if (s.on && s.t !== null && s.t !== undefined && isFinite(Number(s.t))) {
    var keep = sel, go = function (st) {
      if (st && H && H.entries.length) {
        me.scrub(Number(s.t));
        if (keep && G.by[keep]) pick(keep);   // the scrubber drops a selection; the view had one
      }
      if (done) done(me.viewState());
    };
    if (H && H.entries.length) go(true); else me.history('', 0, 2000, go);
  } else if (done) done(me.viewState());
  return true;
};

function viewSay(t, bad) {
  var e = q('.atlas-view-say');
  e.text(t || '').prop('hidden', !t);
  e[0].className = 'atlas-view-say' + (bad ? ' bad' : '');
}
function fillViews(r) {
  var box = q('.atlas-view-pick')[0];
  if (!box) return;
  box.textContent = '';
  var first = el('option', '', 'saved views…');
  first.value = '';
  box.appendChild(first);
  (r.views || []).forEach(function (v) {
    var o = el('option', '', v.name + (v.pins ? ' · ' + v.pins + (v.pins === 1 ? ' pin' : ' pins') : ''));
    o.value = v.name;
    box.appendChild(o);
  });
  box.value = viewName || '';
}
// me.views(cb): the views saved on this instance, {views: [{name, lens, pins, time}], last}
me.views = function (cb) {
  send_view('list', '', {}, function (r) {
    var ok = !!r && r.status === 'ok';
    if (ok) fillViews(r);
    if (cb) cb(ok ? { views: r.views || [], last: r.last || '' } : false);
  });
};
// me.saveView(name[, cb]): keep what is on screen under a name; it becomes the
// view the next page load restores
me.saveView = function (name, cb) {
  name = String(name || '').trim();
  if (!name) { viewSay('Give the view a name first.', true); if (cb) cb(false); return; }
  send_view('save', name, me.viewState(), function (r) {
    if (!r || r.status !== 'ok') { viewSay('Not saved: ' + ((r && r.msg) || 'no answer'), true); if (cb) cb(false); return; }
    viewName = name;
    q('.atlas-view-name').prop('value', name);
    viewSay('Saved the view "' + name + '" on this instance.');
    me.views(function () { if (cb) cb(r); });
  });
};
// me.loadView(name[, cb]): open a saved view ('' = the last one). cb gets
// {name, view} or false when there is no such view.
me.loadView = function (name, cb) {
  name = String(name || '').trim();
  send_view('load', name, {}, function (r) {
    if (!r || r.status !== 'ok') { viewSay('Not opened: ' + ((r && r.msg) || 'no answer'), true); if (cb) cb(false); return; }
    if (!r.exists || !r.view) { if (cb) cb(false); return; }
    viewName = r.name;
    q('.atlas-view-name').prop('value', r.name);
    q('.atlas-view-pick').prop('value', r.name);
    viewSay('');
    me.applyView(r.view, function (st) { if (cb) cb({ name: r.name, view: st }); });
  });
};
me.deleteView = function (name, cb) {
  name = String(name || '').trim();
  send_view('delete', name, {}, function (r) {
    if (!r || r.status !== 'ok') { viewSay('Not deleted: ' + ((r && r.msg) || 'no answer'), true); if (cb) cb(false); return; }
    if (viewName === name) viewName = '';
    viewSay('Deleted the view "' + name + '". What is on screen stays as it is.');
    me.views(function () { if (cb) cb(r); });
  });
};
// on a page load: ?view=<name>, else the last view (the outline keeps ?view=list)
function restoreView() {
  var want = new URLSearchParams(location.search).get('view');
  if (want === 'list') want = '';
  me.views();
  me.loadView(want || '');
}

// me.publishView(lib, name[, cb]): write what is on screen as a new control
// with a static scene facet - the map's own scene with its state filled in.
// Three commands that already exist and journal their own writes do it:
// dev.code.create_control, write_control_scene and set_control_meta. cb gets
// {ok, lib, ctl, nodes, lines} or {ok: false, msg}.
me.publishView = function (lib, name, cb) {
  lib = String(lib || '').trim();
  name = String(name || '').trim();
  function no(msg) { viewSay('Not published: ' + msg, true); if (cb) cb({ ok: false, msg: msg }); }
  if (!lib || !name) return no('name a library and a new control.');
  if (!G.by[lib] || G.by[lib].k !== 'library') return no('there is no library "' + lib + '".');
  if (!/^[A-Za-z0-9_-]+$/.test(name)) return no('a control name is letters, digits, - and _.');
  if (G.by[lib + '.' + name]) return no(lib + '.' + name + ' already exists.');
  var f = frame();
  me.call('dev', 'code', 'read_control_scene', { lib: 'atlas', ctl: 'field' }, function (r) {
    var a = answer(r);
    if (!a.ok || !a.d.scene) return no('the scene of atlas.field could not be read: ' + a.msg);
    var scene = JSON.parse(JSON.stringify(a.d.scene)), count = 0, vals = {}, k;
    (scene.nodes || []).forEach(function (n) { delete n.affordances; });   // a published view is looked at, not tapped
    for (k in f.arrs) { vals[k] = f.arrs[k]; count += f.arrs[k].length; }
    vals.lines = f.lines;
    vals.tags = f.tags;
    vals.halos = f.halos;
    (scene.state || []).forEach(function (s) { if (vals[s.name]) s.value = vals[s.name]; });
    var desc = 'A view of the atlas map' + (viewName ? ' ("' + viewName + '")' : '') + ', published ' + (function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })(new Date()) + ': ' +
      count + ' nodes and ' + f.lines.length + ' links as a static scene (lens ' + (gaps ? 'gaps' : lens) + (blastAddr ? ' of ' + blastAddr : '') +
      (sel ? ', selected ' + sel : '') + '). A snapshot - it does not follow the store.';
    me.call('dev', 'code', 'create_control', { lib: lib, name: name, desc: desc, author: '', nn_sessionid: '' }, function (r1) {
      var a1 = answer(r1);
      if (!a1.ok) return no(a1.msg);
      me.call('dev', 'code', 'write_control_scene', { lib: lib, ctl: name, scene: scene, base: '',
        label: 'Published from the atlas map: the view on screen as a static scene', author: '', nn_sessionid: '' }, function (r2) {
        var a2 = answer(r2);
        if (!a2.ok) return no('the control ' + lib + '.' + name + ' was created but its scene was not written: ' + a2.msg);
        me.call('dev', 'code', 'set_control_meta', { lib: lib, ctl: name, desc: desc, groups: '' }, function (r3) {
          var a3 = answer(r3);
          viewSay('Published as ' + lib + '.' + name + ' (' + count + ' nodes, ' + f.lines.length + ' links). It is admin-only until you open it.' +
            (a3.ok ? '' : ' Its description was not saved: ' + a3.msg));
          reload(lib, function () {
            card(sel);
            if (cb) cb({ ok: true, lib: lib, ctl: name, nodes: count, lines: f.lines.length });
          });
        });
      });
    });
  });
};

// ── peers: other instances as nodes, and a peer's own atlas beside this one ──
// The peer nodes come with the graph. A peer's atlas is fetched only when
// asked (send_peer_graph -> atlas.atlas.peer_graph -> peer.service.exec); a
// lens or a filter never fetches it. Nothing is written anywhere.
me.peers = function () {
  return G.nodes.filter(function (n) { return n.k === 'peer' && !n.via; }).map(function (n) {
    var pg = PEERG[n.uuid];
    return { a: n.a, uuid: n.uuid, name: n.l, connected: !!n.connected, tcp: !!n.tcp, udp: !!n.udp, relay: !!n.relay, open: !!pg, nodes: pg ? pg.count : 0 };
  });
};
me.peerFacts = function (addr) { var n = G.by[addr]; return (n && n.k === 'peer' && !n.via) ? peerFacts(n) : null; };
// me.openPeer(uuid[, focus, depth, kinds, cb]): no focus = the peer's libraries
// and controls (replaces what was loaded from it); a focus = the nodes within
// depth links of that address on the peer, added to what is loaded.
// cb({ok, uuid, nodes, added, root} | {ok: false, msg}). Returns false when the
// map has no such peer.
me.openPeer = function (uuid, focus, depth, kinds, cb) {
  uuid = String(uuid || '');
  focus = String(focus || '');
  var pa = 'peer~' + uuid;
  if (!G.by[pa] || G.by[pa].k !== 'peer') { if (cb) cb({ ok: false, uuid: uuid, msg: 'this map has no peer ' + uuid }); return false; }
  if (kinds === undefined || kinds === null) kinds = focus ? '' : PEER_KINDS;
  send_peer_graph(uuid, focus, Number(depth) || 0, String(kinds), function (r) {
    if (!r || r.status !== 'ok') { if (cb) cb({ ok: false, uuid: uuid, msg: (r && r.msg) || 'no answer' }); return; }
    var pg = PEERG[uuid];
    if (!pg || !focus) pg = PEERG[uuid] = { nodes: {}, edges: {}, root: '', count: 0 };
    var pre = pa + '~', added = 0;
    (r.nodes || []).forEach(function (n) {
      if (!n || typeof n.a !== 'string' || n.a.indexOf(pre) !== 0 || n.a.indexOf(':') >= 0 || !n.k) return;   // only what is under this peer's prefix
      if (!pg.nodes[n.a]) added++;
      n.via = uuid;
      if (n.l === undefined || n.l === null) n.l = n.ra || n.a;
      pg.nodes[n.a] = n;
    });
    (r.edges || []).forEach(function (e) { if (e && e.f && e.t && e.k) pg.edges[e.f + '>' + e.t + '>' + e.k] = e; });
    if (r.root && pg.nodes[r.root]) pg.root = r.root;
    pg.count = Object.keys(pg.nodes).length;
    ingest(lastR);
    layout();
    if (listMode) outline();
    if (sel && !G.by[sel]) sel = null;
    flash = { a: sel, t: (focus ? 'Added ' + added + ' nodes around ' + focus + ' from ' : 'Loaded ' + pg.count + ' nodes from the atlas of ') + G.by[pa].l + '.' };
    push();
    card(sel);
    if (cb) cb({ ok: true, uuid: uuid, nodes: pg.count, added: added, root: pg.root });
  });
  return true;
};
me.closePeer = function (uuid) {
  if (!PEERG[uuid]) return false;
  delete PEERG[uuid];
  if (sel && G.by[sel] && G.by[sel].via === uuid) sel = G.by['peer~' + uuid] ? 'peer~' + uuid : null;
  ingest(lastR);
  layout();
  if (listMode) outline();
  push();
  card(sel);
  return true;
};
function peerActs(body, n) {
  var row = el('div', 'c-acts'), say = el('div', 'c-say');
  function tell(t, bad) { say.textContent = t || ''; say.className = 'c-say' + (bad ? ' bad' : ''); }
  if (flash && flash.a === n.a) { tell(flash.t, flash.bad); flash = null; }
  function go(b, uuid, focus, depth, kinds) {
    b.disabled = true;
    tell('Asking the peer…');
    me.openPeer(uuid, focus, depth, kinds, function (r) {
      if (r.ok) return;   // the card was drawn again with what came back
      b.disabled = false;
      tell('Not loaded: ' + r.msg, true);
    });
  }
  if (n.via) {
    row.appendChild(btn('load what is around this', 'Ask the peer for the nodes one link away from this one and add them to the map', function (b) { go(b, n.via, n.ra, 1, ''); }));
  } else if (n.uuid) {
    var open = !!PEERG[n.uuid];
    row.appendChild(btn(open ? "reload this peer's atlas" : "open this peer's atlas", "Ask this peer for its own atlas (its libraries and controls) and draw it beside this instance's map. Read-only; nothing is saved.", function (b) { go(b, n.uuid, '', 0, PEER_KINDS); }));
    if (open) row.appendChild(btn('close its atlas', 'Take what was read from this peer off the map', function () { me.closePeer(n.uuid); }));
  }
  body.appendChild(row);
  body.appendChild(say);
}

// ── the outline: the same graph without WebGL ───────────────────────────────
function outline() {
  var box = q('.atlas-outline')[0];
  box.textContent = '';
  // the time scrubber in the outline: what it lights is marked, the rest is
  // dimmed, and the libraries and controls that hold a lit row are opened
  var sc = scrubInfo(), lit = sc ? sc.lit : null, curA = null;
  if (sc && sc.cur) curA = entryNode(sc.cur) || (sc.cur.lib + '.' + sc.cur.ctl);
  box.className = String(box.className || 'atlas-outline').replace(/\s*ol-replay/g, '') + (lit ? ' ol-replay' : '');
  function mark(node, a) {
    if (lit && lit[a]) node.className += ' ol-lit';
    if (curA && a === curA) node.className += ' ol-cur';
    return node;
  }
  function name(a) {
    var s = mark(el('span', 'ol-name', G.by[a].l), a);
    s.addEventListener('click', function (ev) { ev.preventDefault(); pick(a); });
    return s;
  }
  (G.kids['~'] || []).forEach(function (l) {
    var dl = el('details');
    var sl = el('summary');
    sl.appendChild(name(l));
    var cs = kidsOf(l, 'control');
    sl.appendChild(el('span', 'ol-kind', cs.length + ' controls'));
    dl.appendChild(sl);
    cs.forEach(function (c) {
      var dc = el('details');
      var sc = el('summary');
      sc.appendChild(name(c));
      var ks = leaves(c);
      if (lit && (lit[c] || ks.some(function (k) { return lit[k]; }))) { dc.open = true; dl.open = true; }
      sc.appendChild(el('span', 'ol-kind', ks.length + ' parts'));
      dc.appendChild(sc);
      ks.forEach(function (k) {
        var row = mark(el('div', 'ol-row', G.by[k].l), k);
        row.appendChild(el('span', 'ol-kind', G.by[k].k));
        row.addEventListener('click', function () { pick(k); });
        dc.appendChild(row);
      });
      dl.appendChild(dc);
    });
    kidsOf(l, 'asset').forEach(function (k) {
      var row = el('div', 'ol-row', G.by[k].a.slice(l.length + 1));
      row.appendChild(el('span', 'ol-kind', 'asset'));
      row.addEventListener('click', function () { pick(k); });
      dl.appendChild(row);
    });
    box.appendChild(dl);
  });
  // the peers this instance knows, and the libraries read from an opened one
  var ps = ((G.ring || {})['~'] || []).filter(function (a) { return vis(G.by[a]); });
  if (ps.length) {
    var dp = el('details'), sp = el('summary', '', 'peers');
    sp.appendChild(el('span', 'ol-kind', ps.length + ' known'));
    dp.appendChild(sp);
    ps.forEach(function (a) {
      var n = G.by[a], row = el('div', 'ol-row', n.l);
      row.appendChild(el('span', 'ol-kind', (n.connected ? 'connected' : 'not connected') + (PEERG[n.uuid] ? ' · atlas loaded' : '')));
      row.addEventListener('click', function () { pick(a); });
      dp.appendChild(row);
      (G.kids[a + '~~'] || []).forEach(function (l) {
        if (!vis(G.by[l])) return;
        var r2 = el('div', 'ol-row', n.l + ' / ' + G.by[l].l);
        r2.appendChild(el('span', 'ol-kind', G.by[l].k));
        r2.addEventListener('click', function () { pick(l); });
        dp.appendChild(r2);
      });
    });
    box.appendChild(dp);
  }
}

function showList(why) {
  listMode = true;
  q('.atlas-viewer').prop('hidden', true);
  q('.atlas-legend').prop('hidden', true);
  q('.atlas-outline').prop('hidden', false);
  note(why);
  outline();
}

function probeWebGL() {
  try {
    var c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}

// me.fit(): frame the whole map. The stage's frameAll sets the camera from the
// bounding box's diagonal, which left the map at about half the canvas; this
// then moves the camera in or out until the outermost node sits near the edge.
me.fit = function () {
  if (!host) return false;
  host.frameAll();
  var s = host.stage;
  if (!s || !s.orbit || typeof s._applyOrbit !== 'function' || typeof s.anchor !== 'function' || !s.canvas) return true;
  var W = s.canvas.clientWidth, H = s.canvas.clientHeight, pts = [], k;
  if (!W || !H) return true;
  for (k in ARR) pts = pts.concat(host.state[ARR[k]] || []);
  if (!pts.length) return true;
  for (var i = 0; i < 5; i++) {
    s._applyOrbit();
    if (s.camera && s.camera.updateMatrixWorld) s.camera.updateMatrixWorld();
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    pts.forEach(function (p) {
      var a = s.anchor(p);
      if (!isFinite(a.x) || !isFinite(a.y)) return;
      x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x); y0 = Math.min(y0, a.y); y1 = Math.max(y1, a.y);
    });
    if (!(x1 >= x0)) break;
    // centre the drawn box on the canvas: the tilted camera otherwise leaves the
    // map low, with the top third empty. Pan the orbit target in the view plane.
    var cx = (x0 + x1) / 2 - W / 2, cy = (y0 + y1) / 2 - H / 2;
    var cam = s.camera, m = cam && cam.matrixWorld && cam.matrixWorld.elements, t = s.orbit.target;
    if (m && t && cam.fov && (Math.abs(cx) > 2 || Math.abs(cy) > 2)) {
      var wpp = 2 * s.orbit.dist * Math.tan(cam.fov * Math.PI / 360) / H;
      t.x += (m[0] * cx - m[4] * cy) * wpp;
      t.y += (m[1] * cx - m[5] * cy) * wpp;
      t.z += (m[2] * cx - m[6] * cy) * wpp;
    }
    var f = Math.max((x1 - x0) / (0.8 * W), (y1 - y0) / (0.84 * H));   // side margin leaves room for labels beside the outer hubs
    if (!(f > 0) || !isFinite(f)) break;
    if (Math.abs(f - 1) < 0.01 && Math.abs(cx) <= 2 && Math.abs(cy) <= 2) break;
    s.orbit.dist = Math.max(2, Math.min(80, s.orbit.dist * f));
  }
  s._applyOrbit();
  if (s.requestRender) s.requestRender();
  return true;
};

// Labels are DOM boxes of a fixed size laid over the canvas, so neighbours can
// land on top of each other. After the stage has placed them: the earlier (more
// important) label keeps its place, a later one that would cover it is moved a
// line up or down, and hidden when neither is free. Runs only when a label moved.
var tidySig = '';
function tidyLabels() {
  if (!host || !document.body.contains(ME)) return;
  requestAnimationFrame(tidyLabels);
  var els = q('.atlas-viewer .ss-label').toArray().filter(function (e) { return e.style.display !== 'none'; });
  var sig = els.map(function (e) { return e.style.left + e.style.top + e.style.fontSize + e.textContent; }).join('|');
  if (sig === tidySig) return;
  tidySig = sig;
  var items = els.map(function (e, i) {
    return { e: e, i: i, x: parseFloat(e.style.left) || 0, y: parseFloat(e.style.top) || 0, w: e.offsetWidth, h: e.offsetHeight, fs: parseFloat(e.style.fontSize) || 9 };
  });
  items.sort(function (a, b) { return b.fs - a.fs || a.i - b.i; });
  var placed = [], vw = q('.atlas-viewer')[0], midX = ((vw && vw.clientWidth) || 0) / 2;
  function free(x0, y0, x1, y1) {
    if (midX && (x0 < 6 || x1 > 2 * midX - 6)) return false;   // keep a label off the canvas edge
    for (var j = 0; j < placed.length; j++) {
      var p = placed[j];
      if (x0 < p[2] && x1 > p[0] && y0 < p[3] && y1 > p[1]) return false;
    }
    return true;
  }
  items.forEach(function (it) {
    // slots, nearest first: above the node (the stage's own place), beside it on
    // the right or left, one line higher, then below. Never further than that:
    // a label two lines away reads as belonging to another node.
    // Every slot clears the node's own disc (about 7px radius): the stage puts
    // the label's bottom edge on the node centre, which covered its top half.
    var out = it.x >= midX ? 1 : -1, side = (it.w / 2 + 11) * out, mid = it.h / 2;
    var tries = [[0, -8], [side, mid], [-side, mid], [0, -8 - it.h], [0, it.h + 10], [side, mid + it.h], [side, mid - it.h], [side + 24 * out, mid], [-side, mid + it.h], [-side, mid - it.h]], ok = false;
    for (var t = 0; t < tries.length && !ok; t++) {
      var dx = tries[t][0], dy = tries[t][1];
      var x0 = it.x - it.w / 2 + dx, x1 = it.x + it.w / 2 + dx, y1 = it.y + dy, y0 = y1 - it.h;
      if (free(x0, y0, x1, y1)) {
        placed.push([x0, y0, x1, y1]);
        it.e.style.marginTop = dy ? dy + 'px' : '';
        it.e.style.marginLeft = dx ? dx + 'px' : '';
        it.e.style.visibility = '';
        ok = true;
      }
    }
    if (!ok) { it.e.style.marginTop = ''; it.e.style.marginLeft = ''; it.e.style.visibility = 'hidden'; }
  });
}

function boot() {
  var forced = new URLSearchParams(location.search).get('view') === 'list';
  if (forced || !probeWebGL()) {
    showList(forced ? 'Outline view.' : 'No WebGL here - showing the outline instead of the 3D map.');
    return;
  }
  var timer = setTimeout(function () { showList('The 3D map did not start - showing the outline.'); }, 8000);
  installControl(q('.atlas-viewer')[0], 'app', 'scenehost', function (api) {
    me.host = api;
    api.waitReady(function () {
      clearTimeout(timer);
      if (api.headless) { showList('No WebGL here - showing the outline instead of the 3D map.'); return; }
      if (listMode) return;   // the timeout already swapped views
      api.hostData = { onPick: function (addr) { pick(addr); } };
      api.state.onSceneTap = function (id) { if (!id && sel) pick(null); };
      api.addControl('atlas', 'field', {}, 'field').then(function () {
        host = api;
        push();
        me.fit();
        tidyLabels();
      });
    });
  }, {});
}

me.ready = function () {
  q('.atlas-search').on('input', function () { search(this.value); });
  q('input[data-kind]').on('change', function () { me.setKind($(this).attr('data-kind'), this.checked); });
  q('input[data-edge]').on('change', function () { me.setEdge($(this).attr('data-edge'), this.checked); });
  q('input[data-lens]').on('change', function () { me.setGaps(this.checked); });
  q('.atlas-lens').on('change', function () { me.lens(this.value); });
  q('.atlas-scrub-on').on('change', function () {
    if (!this.checked) { me.scrub(null); return; }
    if (H && H.entries.length) { me.scrub(H.to); return; }
    me.history('', 0, 2000, function (st) {
      if (st && H.entries.length) me.scrub(H.to);
      else { syncScrub(); if (st) note('No edits are recorded in the patch journals yet.'); }
    });
  });
  q('.atlas-scrub-range').on('input', function () { me.scrub(Number(this.value)); });
  q('.atlas-scrub-win').on('change', function () { me.scrubWindow(this.value); });
  q('.atlas-scrub-play').on('click', function () { if (playing) me.stop(); else me.play(); });
  q('.atlas-reindex').on('click', function () {
    var b = this;
    b.disabled = true;
    send_index('', function () {
      load(function () {
        b.disabled = false;
        if (sel && !G.by[sel]) sel = null;
        if (listMode) outline();
        push();
        card(sel);
      });
    });
  });
  q('.atlas-view-pick').on('change', function () { if (this.value) me.loadView(this.value); });
  q('.atlas-view-save').on('click', function () { me.saveView(q('.atlas-view-name').prop('value')); });
  q('.atlas-view-del').on('click', function () {
    var b = this, n = String(q('.atlas-view-name').prop('value') || '').trim();
    if (!n) { viewSay('Name the view to delete.', true); return; }
    if (b.textContent !== 'really delete?') { b.textContent = 'really delete?'; return; }
    b.textContent = 'delete';
    me.deleteView(n);
  });
  q('.atlas-pub-go').on('click', function () { me.publishView(q('.atlas-pub-lib').prop('value'), q('.atlas-pub-ctl').prop('value')); });
  load(function () { boot(); restoreView(); });
};
