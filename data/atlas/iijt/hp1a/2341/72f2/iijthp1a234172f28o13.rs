let g = load_all();
let mut out = DataObject::new();
let node = match g.nodes.get(&addr) {
    Some(n) => n.clone(),
    None => {
        out.put_string("status", "err");
        out.put_string("msg", &format!("no node at '{}'", addr));
        return out;
    }
};
let side = |a: &str, ek: &str| -> DataObject {
    let mut o = DataObject::new();
    o.put_string("a", a);
    o.put_string("k", ek);
    if let Some(n) = g.nodes.get(a) {
        o.put_string("l", &sget(n, "l"));
        o.put_string("nk", &sget(n, "k"));
    }
    o
};
let mut outs = DataArray::new();
let mut ins = DataArray::new();
for (f, t, ek) in &g.edges {
    if f == &addr { outs.push_object(side(t, ek)); }
    if t == &addr { ins.push_object(side(f, ek)); }
}
let kind = sget(&node, "k");
let lib = sget(&node, "lib");
let ctl = sget(&node, "ctl");
let label = sget(&node, "l");
let mut detail = DataObject::new();
let api = crate::api::new();
// Live detail is best effort: a failed read leaves the card without it.
let (l2, c2, n2, k2) = (lib.clone(), ctl.clone(), label.clone(), kind.clone());
let got = std::panic::catch_unwind(move || {
    let mut d = DataObject::new();
    if k2 == "command" {
        let c = api.dev.code.read_command(l2, c2, n2);
        for key in ["desc", "returntype", "type", "groups"] {
            let v = sget(&c, key);
            if !v.is_empty() { d.put_string(key, &v); }
        }
        if c.has("params") && c.get_property("params").is_array() { d.put_array("params", c.get_array("params")); }
        let ext = { let t = sget(&c, "type"); if t == "rust" || t.is_empty() { "rs".to_string() } else { t } };
        let src = sget(&c, &ext);
        d.put_int("lines", src.lines().count() as i64);
        d.put_string("head", &clip(&src, 1200));
    } else if k2 == "control" {
        // the full description and tags: the node's own d is clipped, and the
        // card's edit gesture must never save a clipped text back
        let c = api.dev.editcontrol.get_control(l2, c2);
        for key in ["desc", "tags", "groups"] {
            let v = sget(&c, key);
            if !v.is_empty() { d.put_string(key, &v); }
        }
        d.put_boolean("full", true);
    } else if k2 == "library" {
        if let Ok(t) = std::fs::read_to_string(format!("data/{}/meta.json", l2)) {
            if t.trim_start().starts_with('{') {
                if let Ok(m) = DataObject::try_from_string(&t) {
                    for key in ["desc", "tags", "groups"] {
                        let v = sget(&m, key);
                        if !v.is_empty() { d.put_string(key, &v); }
                    }
                    d.put_boolean("full", true);
                }
            }
        }
    } else if k2 == "facet" && n2 != "scene" {
        let f = api.dev.code.read_control_facet(l2, c2, n2);
        let src = sget(&f, "source");
        d.put_int("lines", src.lines().count() as i64);
        d.put_string("hash", &sget(&f, "hash"));
        d.put_string("head", &clip(&src, 1200));
    }
    d
});
if let Ok(d) = got { detail = d; }
out.put_string("status", "ok");
out.put_object("node", node);
out.put_array("out", outs);
out.put_array("in", ins);
out.put_object("detail", detail);
out