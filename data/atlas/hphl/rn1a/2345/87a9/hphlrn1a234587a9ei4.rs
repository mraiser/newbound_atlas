let rt = match catch_unwind(runtime_part) {
    Ok(r) => r,
    Err(_) => {
        let mut o = DataObject::new();
        o.put_string("status", "err");
        o.put_string("msg", "the runtime source could not be read");
        return o;
    }
};
let mut nodes = DataArray::new();
let mut counts = DataObject::new();
for n in &rt.nodes {
    let rk = sget(n, "rk");
    let c = if counts.has(&rk) { counts.get_int(&rk) } else { 0 };
    counts.put_int(&rk, c + 1);
    nodes.push_object(n.clone());
}
let mut edges = DataArray::new();
for (f, t, k) in &rt.edges {
    let mut e = DataObject::new();
    e.put_string("f", f);
    e.put_string("t", t);
    e.put_string("k", k);
    edges.push_object(e);
}
let mut o = DataObject::new();
o.put_string("status", "ok");
o.put_int("node_count", rt.nodes.len() as i64);
o.put_int("edge_count", rt.edges.len() as i64);
o.put_int("masked", rt.masked);
o.put_object("counts", counts);
o.put_array("nodes", nodes);
o.put_array("edges", edges);
o