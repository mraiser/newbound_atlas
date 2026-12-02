let t0 = std::time::Instant::now();
let cap: usize = if limit <= 0 { 500 } else if limit > 5000 { 5000 } else { limit as usize };
let want = lib.trim().to_string();
let all = want.is_empty() || want == "*";
let known = lib_ids();
let mut out = DataObject::new();
if !all && !known.iter().any(|l| l == &want) {
    out.put_string("status", "err");
    out.put_string("msg", &format!("no library '{}'", want));
    return out;
}
let libs: Vec<String> = if all { known } else { vec![want.clone()] };
let store = DataStore::new();
// (time, lib, ctl, patch number, entry)
let mut rows: Vec<(i64, String, String, i64, DataObject)> = Vec::new();
let (mut read, mut with) = (0i64, 0i64);
let mut errors = DataArray::new();
for l in &libs {
    for (name, _id) in ctl_pairs(&store, l) {
        read += 1;
        // the journal is read only through dev.code.list_control_patches, by name
        let (l2, n2, per) = (l.clone(), name.clone(), cap as i64);
        let got = catch_unwind(AssertUnwindSafe(move || {
            let mut a = DataObject::new();
            a.put_string("lib", &l2);
            a.put_string("ctl", &n2);
            a.put_int("limit", per);
            Command::lookup("dev", "code", "list_control_patches").execute(a)
        }));
        let r = match got {
            Ok(Ok(r)) => r,
            _ => { errors.push_string(&format!("{}.{}: the journal could not be read", l, name)); continue; }
        };
        let r = if r.has("a") && r.get_property("a").is_object() { r.get_object("a") } else { r };
        if sget(&r, "status") != "ok" || !r.has("patches") || !r.get_property("patches").is_array() {
            errors.push_string(&format!("{}.{}: {}", l, name, sget(&r, "msg")));
            continue;
        }
        let ps = r.get_array("patches");
        let mut any = false;
        for i in 0..ps.len() {
            let v = ps.get_property(i);
            if !v.is_object() { continue; }
            let p = v.object();
            let t = entry_time(&p);
            if t <= since && since > 0 { continue; }
            // never the old/new bodies: only what names the edit
            let mut e = DataObject::new();
            e.put_int("time", t);
            e.put_string("lib", l);
            e.put_string("ctl", &name);
            e.put_string("facet", &sget(&p, "facet"));
            e.put_string("cmd", &sget(&p, "cmd"));
            e.put_string("op", &sget(&p, "op"));
            e.put_string("label", &sget(&p, "label"));
            e.put_string("author", &sget(&p, "author"));
            let pid = sget(&p, "patch_id");
            e.put_string("patch_id", &pid);
            rows.push((t, l.clone(), name.clone(), patch_no(&pid), e));
            any = true;
        }
        if any { with += 1; }
    }
}
rows.sort_by(|x, y| (x.0, &x.1, &x.2, x.3).cmp(&(y.0, &y.1, &y.2, y.3)));
let total = rows.len();
let skip = if total > cap { total - cap } else { 0 };
let mut entries = DataArray::new();
let (mut from, mut to) = (0i64, 0i64);
for (i, row) in rows.iter().enumerate() {
    if i < skip { continue; }
    if i == skip { from = row.0; }
    to = row.0;
    entries.push_object(row.4.clone());
}
out.put_string("status", "ok");
out.put_string("lib", if all { "" } else { &want });
out.put_int("since", since);
out.put_int("limit", cap as i64);
out.put_int("count", (total - skip) as i64);
out.put_int("total", total as i64);
out.put_boolean("truncated", skip > 0);
out.put_int("from", from);
out.put_int("to", to);
out.put_int("controls", read);
out.put_int("with_history", with);
out.put_array("errors", errors);
out.put_int("ms", t0.elapsed().as_millis() as i64);
out.put_array("entries", entries);
out