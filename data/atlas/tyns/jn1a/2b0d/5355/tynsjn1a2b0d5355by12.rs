// As a signed-in non-admin in the given groups: every node as the focus, with
// a 5-deep story. A focus the caller may not see answers exactly like a
// missing one; a pack never names (in any list, group, path or story) a node
// the expectation hides; no memory notes, runtime or peer nodes at all.
let t0 = std::time::Instant::now();
let gs: Vec<String> = groups.split(',').map(|x| x.trim().to_string()).filter(|x| !x.is_empty() && x != "admin").collect();
let g2 = load_all();
let ex = Expect::new(&g2, gs.clone());
let mut cx = Ctx::new(load_all(), Viewer { admin: false, groups: gs.clone() });
let addrs: Vec<String> = g2.order.clone();
let n = addrs.len();
let mut checks = DataArray::new();
let (mut fails, mut shown, mut hidden, mut stricter) = (0i64, 0i64, 0i64, 0i64);
let mut add = |name: &str, ok: bool, detail: String, fails: &mut i64| {
    if ok { return; }
    *fails += 1;
    if *fails <= 25 {
        let mut c = DataObject::new();
        c.put_string("check", name);
        c.put_boolean("ok", false);
        c.put_string("detail", &detail);
        checks.push_object(c);
    }
};
let missing = cx.pack("no.such.node", "", 0, "plain");
add("a missing focus says so", sget(&missing, "msg") == "no node at 'no.such.node'", sget(&missing, "msg"), &mut fails);
for (i, a) in addrs.iter().enumerate() {
    let story: Vec<String> = (1..=5).map(|j| addrs[(i + j * 7) % n].clone()).collect();
    let p = cx.pack(a, &story.join(","), 60000, "technical");
    let ok = sget(&p, "status") == "ok";
    if !ex.ok(&g2, a) {
        hidden += 1;
        add("a hidden focus answers like a missing one", !ok && sget(&p, "msg") == format!("no node at '{}'", a), a.clone(), &mut fails);
        continue;
    }
    if !ok { stricter += 1; continue; }
    shown += 1;
    add("no memory notes for non-admins", p.get_array("notes").len() == 0, a.clone(), &mut fails);
    add("no source for non-admins", !p.get_object("card").has("head"), a.clone(), &mut fails);
    for x in named(&p) {
        // a name with no node (a deleted command still in a journal) counts as hidden
        if !g2.nodes.contains_key(&x) { add("a pack names only what the caller may see", x.is_empty() || x.matches('.').count() < 2, format!("the pack for {} names {}, which has no node", a, x), &mut fails); continue; }
        add("a pack names only what the caller may see", ex.ok(&g2, &x), format!("the pack for {} names {}", a, x), &mut fails);
    }
}
let mut out = DataObject::new();
out.put_string("status", if fails == 0 { "ok" } else { "err" });
out.put_boolean("all_ok", fails == 0);
let mut ga = DataArray::new();
for x in &gs { ga.push_string(x); }
out.put_array("groups", ga);
out.put_int("nodes", n as i64);
out.put_int("shown", shown);
out.put_int("hidden", hidden);
out.put_int("stricter", stricter);
out.put_int("failures", fails);
out.put_int("ms", t0.elapsed().as_millis() as i64);
out.put_array("checks", checks);
out
