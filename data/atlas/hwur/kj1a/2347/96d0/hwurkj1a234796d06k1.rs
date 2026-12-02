let p = match catch_unwind(peers_part) {
    Ok(p) => p,
    Err(_) => {
        let mut o = DataObject::new();
        o.put_string("status", "err");
        o.put_string("msg", "the peers source could not be read");
        return o;
    }
};
let mut nodes = DataArray::new();
let mut connected = 0i64;
for n in &p.nodes {
    if n.get_boolean("connected") { connected += 1; }
    nodes.push_object(n.clone());
}
let mut edges = DataArray::new();
for (f, t, k) in &p.edges {
    let mut e = DataObject::new();
    e.put_string("f", f);
    e.put_string("t", t);
    e.put_string("k", k);
    edges.push_object(e);
}
let mut o = DataObject::new();
o.put_string("status", "ok");
o.put_string("source", "peer.peer.peers");
if !p.error.is_empty() { o.put_string("error", &p.error); }
o.put_int("node_count", p.nodes.len() as i64);
o.put_int("edge_count", p.edges.len() as i64);
o.put_int("connected", connected);
o.put_array("nodes", nodes);
o.put_array("edges", edges);
o