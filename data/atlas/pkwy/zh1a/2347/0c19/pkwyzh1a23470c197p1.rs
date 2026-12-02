let store = DataStore::new();
let op = op.trim().to_lowercase();
let name = name.trim().to_string();
let (mut rows, mut last) = index(&store);
let mut out = DataObject::new();
out.put_string("status", "ok");

if op == "list" {
    let mut a = DataArray::new();
    for r in &rows {
        let mut e = DataObject::new();
        e.put_string("name", &s(r, "name"));
        e.put_string("lens", &s(r, "lens"));
        e.put_int("pins", if r.has("pins") && r.get_property("pins").is_int() { r.get_int("pins") } else { 0 });
        e.put_int("time", if r.has("time") && r.get_property("time").is_int() { r.get_int("time") } else { 0 });
        a.push_object(e);
    }
    out.put_int("count", rows.len() as i64);
    out.put_array("views", a);
    out.put_string("last", &last);
    return out;
}

if op == "load" {
    let want = if name.is_empty() { last.clone() } else { name.clone() };
    out.put_string("last", &last);
    if want.is_empty() { out.put_boolean("exists", false); out.put_string("name", ""); return out; }
    let d = match read(&store, &view_id(&want)) {
        Some(d) if d.has("view") && d.get_property("view").is_object() => d,
        _ => {
            if name.is_empty() { out.put_boolean("exists", false); out.put_string("name", &want); return out; }
            return fail(&format!("no saved view '{}'", want));
        }
    };
    out.put_boolean("exists", true);
    out.put_string("name", &want);
    out.put_int("time", if d.has("time") && d.get_property("time").is_int() { d.get_int("time") } else { 0 });
    out.put_object("view", d.get_object("view"));
    // a view opened by name becomes the one the next page load restores
    if !name.is_empty() && last != want { put_index(&store, &rows, &want); out.put_string("last", &want); }
    return out;
}

if name.is_empty() || name.chars().count() > 64 || name.chars().any(|c| c.is_control()) {
    return fail("a view name is 1 to 64 characters with no control characters");
}

if op == "save" {
    if name.to_lowercase() == "list" { return fail("'list' is the outline page's own address - choose another name"); }
    let text = view.to_string();
    if text.len() > 400_000 { return fail(&format!("the view is {} bytes; at most 400000 are stored", text.len())); }
    let known = rows.iter().position(|r| s(r, "name") == name);
    if known.is_none() && rows.len() >= 200 { return fail("200 views are saved already - delete one first"); }
    let id = view_id(&name);
    let now = time();
    let lens = s(&view, "lens");
    let pins = if view.has("pins") && view.get_property("pins").is_object() { view.get_object("pins").keys().len() as i64 } else { 0 };
    let mut d = DataObject::new();
    d.put_string("name", &name);
    d.put_int("time", now);
    d.put_object("view", view.deep_copy());
    write(&store, &id, d);
    let mut row = DataObject::new();
    row.put_string("name", &name);
    row.put_string("id", &id);
    row.put_int("time", now);
    row.put_string("lens", &lens);
    row.put_int("pins", pins);
    match known { Some(i) => rows[i] = row, None => rows.push(row) }
    last = name.clone();
    put_index(&store, &rows, &last);
    out.put_string("name", &name);
    out.put_string("record", &format!("runtime/{}", id));
    out.put_boolean("replaced", known.is_some());
    out.put_int("bytes", text.len() as i64);
    out.put_int("count", rows.len() as i64);
    out.put_string("last", &last);
    return out;
}

if op == "delete" {
    let id = view_id(&name);
    let had = store.exists("runtime", &id);
    if had { let _ = std::fs::remove_file(store.get_data_file("runtime", &id)); }
    let before = rows.len();
    rows.retain(|r| s(r, "name") != name);
    if !had && rows.len() == before { return fail(&format!("no saved view '{}'", name)); }
    if last == name { last = String::new(); }
    put_index(&store, &rows, &last);
    out.put_string("name", &name);
    out.put_boolean("deleted", true);
    out.put_int("count", rows.len() as i64);
    out.put_string("last", &last);
    return out;
}

fail("op is list, load, save or delete")