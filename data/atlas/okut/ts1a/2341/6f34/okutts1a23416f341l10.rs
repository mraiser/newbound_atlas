let g = load_all();
let k = kinds.trim().to_lowercase();
let all = k == "all";
let mut want: HashSet<String> = HashSet::new();
let rest = k.is_empty();   // every kind but asset, provider kinds (claim, plan, ...) included
if !all && !rest {
    for x in k.split(',') { let x = x.trim(); if !x.is_empty() { want.insert(x.to_string()); } }
}
let mut out = DataObject::new();
let pass = |a: &str| -> bool {
    match g.nodes.get(a) {
        Some(n) => { let nk = sget(n, "k"); all || (rest && nk != "asset") || want.contains(&nk) }
        None => false,
    }
};
let mut keep: HashSet<String> = HashSet::new();
let mut hop: HashMap<String, i64> = HashMap::new();
let d = if depth <= 0 { 1 } else if depth > 6 { 6 } else { depth };
if focus.is_empty() {
    for a in &g.order { if pass(a) { keep.insert(a.clone()); } }
} else {
    if !g.nodes.contains_key(&focus) {
        out.put_string("status", "err");
        out.put_string("msg", &format!("no node at '{}'", focus));
        return out;
    }
    let mut adj: HashMap<&str, Vec<&str>> = HashMap::new();
    for (f, t, _k) in &g.edges {
        let fo = f == &focus || pass(f);
        let to = t == &focus || pass(t);
        if !fo || !to { continue; }
        adj.entry(f.as_str()).or_default().push(t.as_str());
        adj.entry(t.as_str()).or_default().push(f.as_str());
    }
    let mut q: VecDeque<(String, i64)> = VecDeque::new();
    q.push_back((focus.clone(), 0));
    hop.insert(focus.clone(), 0);
    keep.insert(focus.clone());
    while let Some((a, h)) = q.pop_front() {
        if h >= d { continue; }
        if let Some(ns) = adj.get(a.as_str()) {
            for n in ns {
                if keep.insert(n.to_string()) {
                    hop.insert(n.to_string(), h + 1);
                    q.push_back((n.to_string(), h + 1));
                }
            }
        }
    }
}
let mut degree: HashMap<&str, i64> = HashMap::new();
let mut edges = DataArray::new();
let mut ne = 0i64;
let mut ekinds: HashMap<String, i64> = HashMap::new();
for (f, t, ek) in &g.edges {
    if !keep.contains(f) || !keep.contains(t) { continue; }
    *degree.entry(f.as_str()).or_insert(0) += 1;
    *degree.entry(t.as_str()).or_insert(0) += 1;
    *ekinds.entry(ek.clone()).or_insert(0) += 1;
    let mut e = DataObject::new();
    e.put_string("f", f);
    e.put_string("t", t);
    e.put_string("k", ek);
    edges.push_object(e);
    ne += 1;
}
let mut nodes = DataArray::new();
let mut nkinds: HashMap<String, i64> = HashMap::new();
let mut nn = 0i64;
for a in &g.order {
    if !keep.contains(a) { continue; }
    let mut n = g.nodes.get(a).unwrap().clone();
    n.put_int("n", *degree.get(a.as_str()).unwrap_or(&0));
    if let Some(h) = hop.get(a) { n.put_int("hop", *h); }
    *nkinds.entry(sget(&n, "k")).or_insert(0) += 1;
    nodes.push_object(n);
    nn += 1;
}
let mut counts = DataObject::new();
for (kk, v) in nkinds { counts.put_int(&kk, v); }
let mut ecounts = DataObject::new();
for (kk, v) in ekinds { ecounts.put_int(&kk, v); }
out.put_string("status", "ok");
out.put_string("focus", &focus);
out.put_int("depth", if focus.is_empty() { 0 } else { d });
out.put_int("node_count", nn);
out.put_int("edge_count", ne);
out.put_int("graph_nodes", g.nodes.len() as i64);
out.put_int("graph_edges", g.edges.len() as i64);
out.put_object("counts", counts);
out.put_object("edge_counts", ecounts);
let mut provs = DataArray::new();
for p in &g.providers { provs.push_object(p.clone()); }
out.put_array("providers", provs);
out.put_array("nodes", nodes);
out.put_array("edges", edges);
out