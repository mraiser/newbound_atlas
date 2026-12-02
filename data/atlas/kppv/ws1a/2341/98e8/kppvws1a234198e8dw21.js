var me = this;
var ME = document.getElementById(me.UUID);

// atlas.field IS the map: one hosted 3D object on app.scenehost. Its shape is
// the scene facet - each-templates bound to the host's state arrays (roots,
// libs, ctls, cmds, facs, tims, asts, halos, tags, lines), which atlas.atlas
// fills. Nothing is laid out here.
//
// A tapped dot arrives as hit.node = "<template>:<address>". The address is
// handed to the front-end through host.hostData.onPick(address, template).
me.click = function (ctx, hit) {
  var n = (hit && hit.node) || "";
  var i = n.indexOf(":");
  if (i < 0) return;
  var cb = ctx.host.hostData && ctx.host.hostData.onPick;
  if (typeof cb === "function") cb(n.slice(i + 1), n.slice(0, i));
};

me.ready = function () {};
