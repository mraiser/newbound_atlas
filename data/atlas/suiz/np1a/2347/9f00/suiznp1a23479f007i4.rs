let t0 = Instant::now();
let uuid = uuid.trim().to_string();
if !valid_uuid(&uuid) { return fail(&uuid, "not a peer id: expected the 36-character uuid of a known peer"); }
let d = if depth <= 0 { 1 } else if depth > 6 { 6 } else { depth };
let mut params = DataObject::new();
params.put_string("focus", &focus);
params.put_int("depth", d);
params.put_string("kinds", &kinds);
let mut args = DataObject::new();
args.put_string("uuid", &uuid);
args.put_string("app", "atlas");
args.put_string("cmd", "graph");
args.put_object("params", params);

// peer.service.exec by name, on its own thread, so the wait here is bounded
let (tx, rx) = mpsc::channel::<Result<DataObject, String>>();
std::thread::spawn(move || {
    let got = catch_unwind(AssertUnwindSafe(|| Command::lookup("peer", "service", "exec").execute(args)));
    let _ = tx.send(match got {
        Ok(Ok(r)) => Ok(r),
        Ok(Err(_)) => Err("peer.service.exec failed".to_string()),
        Err(_) => Err("peer.service.exec was not found or could not run in this process (no peer service here?)".to_string()),
    });
});
let r = match rx.recv_timeout(Duration::from_millis(PEER_WAIT_MS)) {
    Ok(Ok(r)) => r,
    Ok(Err(m)) => return fail(&uuid, &m),
    Err(_) => return fail(&uuid, &format!("the peer did not answer within {} s", PEER_WAIT_MS / 1000)),
};

// everything read from the answer is guarded: a peer may send anything
let parsed = catch_unwind(AssertUnwindSafe(|| -> Result<DataObject, String> {
    let r = if r.has("a") && r.get_property("a").is_object() { r.get_object("a") } else { r };
    let st = sget(&r, "status");
    let p = if r.has("nodes") && r.get_property("nodes").is_array() { r.clone() }
        else if r.has("data") && r.get_property("data").is_object() && r.get_object("data").has("nodes") && r.get_object("data").get_property("nodes").is_array() { r.get_object("data") }
        else {
            let m = said(&r);
            return Err(if m.is_empty() { "the peer's answer was not an atlas graph (it may have no atlas app)".to_string() } else { format!("no atlas from this peer: {}", m) });
        };
    if st == "err" || sget(&p, "status") == "err" {
        let m = said(&r);
        return Err(if m.is_empty() { "the peer refused".to_string() } else { format!("the peer answered: {}", m) });
    }
    let ns = p.get_array("nodes");
    if ns.len() > PEER_MAX_NODES { return Err(format!("the peer's answer has {} nodes, more than {} - ask for fewer kinds or a focus", ns.len(), PEER_MAX_NODES)); }
    let pa = peer_addr(&uuid);
    let pre = format!("{}~", pa);
    // the peer's name, when this process knows it
    let mut name = String::new();
    for n in peers_part().nodes { if sget(&n, "uuid") == uuid { name = sget(&n, "l"); } }
    let mut have: HashSet<String> = HashSet::new();
    let mut nodes = DataArray::new();
    let mut counts = DataObject::new();
    let mut refused = 0i64;
    let mut root = String::new();
    for i in 0..ns.len() {
        let v = ns.get_property(i);
        if !v.is_object() { refused += 1; continue; }
        let mut n = v.object().deep_copy();
        let ra = sget(&n, "a");
        let k = sget(&n, "k");
        if ra.is_empty() || ra.contains(':') || k.is_empty() || k.contains(':') { refused += 1; continue; }
        let a = format!("{}{}", pre, ra);
        if !have.insert(a.clone()) { refused += 1; continue; }
        n.put_string("a", &a);
        n.put_string("ra", &ra);
        n.put_string("via", &uuid);
        if !n.has("l") || !n.get_property("l").is_string() { n.put_string("l", &ra); }
        if k == "instance" && ra == "~" {
            root = a.clone();
            n.put_string("l", &(if name.is_empty() { "atlas of the peer".to_string() } else { format!("atlas of {}", name) }));
        }
        let c = if counts.has(&k) { counts.get_int(&k) } else { 0 };
        counts.put_int(&k, c + 1);
        nodes.push_object(n);
    }
    let mut edges = DataArray::new();
    let mut ne = 0i64;
    if p.has("edges") && p.get_property("edges").is_array() {
        let es = p.get_array("edges");
        for i in 0..es.len() {
            let v = es.get_property(i);
            if !v.is_object() { continue; }
            let e = v.object();
            let (f, t, k) = (format!("{}{}", pre, sget(&e, "f")), format!("{}{}", pre, sget(&e, "t")), sget(&e, "k"));
            if k.is_empty() || !have.contains(&f) || !have.contains(&t) { continue; }
            let mut o = DataObject::new();
            o.put_string("f", &f);
            o.put_string("t", &t);
            o.put_string("k", &k);
            edges.push_object(o);
            ne += 1;
        }
    }
    if !root.is_empty() {   // the local peer node shows this atlas
        let mut o = DataObject::new();
        o.put_string("f", &pa);
        o.put_string("t", &root);
        o.put_string("k", "atlas");
        edges.push_object(o);
        ne += 1;
    }
    let mut out = DataObject::new();
    out.put_string("status", "ok");
    out.put_string("uuid", &uuid);
    out.put_string("peer", &pa);
    out.put_string("name", &name);
    out.put_string("prefix", &pre);
    out.put_string("root", &root);
    out.put_int("node_count", nodes.len() as i64);
    out.put_int("edge_count", ne);
    if refused > 0 { out.put_int("refused", refused); }
    out.put_object("counts", counts);
    out.put_array("nodes", nodes);
    out.put_array("edges", edges);
    Ok(out)
}));
let mut out = match parsed {
    Ok(Ok(o)) => o,
    Ok(Err(m)) => return fail(&uuid, &m),
    Err(_) => return fail(&uuid, "the peer's answer could not be read as an atlas graph"),
};
out.put_string("focus", &focus);
out.put_int("depth", if focus.is_empty() { 0 } else { d });
out.put_string("kinds", &kinds);
out.put_int("ms", t0.elapsed().as_millis() as i64);
out