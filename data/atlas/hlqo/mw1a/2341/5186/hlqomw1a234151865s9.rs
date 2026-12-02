let all = lib.is_empty() || lib == "*";
let kn = known();
let mut arr = DataArray::new();
let mut found = false;
let mut failed = 0i64;
for l in lib_ids() {
    if !all && l != lib { continue; }
    found = true;
    let mut r = DataObject::new();
    r.put_string("lib", &l);
    match build(&l, &kn) {
        Ok((n, e, ms)) => {
            r.put_int("nodes", n as i64);
            r.put_int("edges", e as i64);
            r.put_int("ms", ms);
        }
        Err(e) => {
            failed += 1;
            r.put_string("error", &e);
        }
    }
    arr.push_object(r);
}
// A forced rebuild also drops the cached provider answers (runtime/atlas/provided),
// so a claim, link or plan item filed a moment ago is in the next graph read.
if let Ok(rd) = std::fs::read_dir(atlas_dir().join("provided")) {
    for e in rd.flatten() {
        if e.file_name().to_string_lossy().ends_with(".json") { let _ = std::fs::remove_file(e.path()); }
    }
}
let mut o = DataObject::new();
if !found {
    o.put_string("status", "err");
    o.put_string("msg", &format!("library '{}' not found", lib));
    return o;
}
o.put_string("status", if failed == 0 { "ok" } else { "err" });
if failed > 0 { o.put_string("msg", &format!("{} library index(es) failed", failed)); }
o.put_string("dir", &atlas_dir().to_string_lossy());
o.put_array("libraries", arr);
o