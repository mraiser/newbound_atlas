// The same inputs give byte-identical JSON: two packs per focus, each from its
// own freshly loaded graph and empty caches.
let t0 = std::time::Instant::now();
let mut a1 = Ctx::new(load_all(), Viewer { admin: true, groups: vec![] });
let mut a2 = Ctx::new(load_all(), Viewer { admin: true, groups: vec![] });
let addrs: Vec<String> = a1.g.order.clone();
let n = addrs.len();
let mut checks = DataArray::new();
let (mut compared, mut fails) = (0i64, 0i64);
for (i, a) in addrs.iter().enumerate() {
    let story: Vec<String> = (1..=3).map(|j| addrs[(i + j * 11) % n].clone()).collect();
    let story = story.join(",");
    for aud in ["plain", "technical"] {
        let x = a1.pack(a, &story, 6000, aud).to_string();
        let y = a2.pack(a, &story, 6000, aud).to_string();
        compared += 1;
        if x != y {
            fails += 1;
            if fails <= 25 {
                let at = x.chars().zip(y.chars()).position(|(p, q)| p != q).unwrap_or(x.len().min(y.len()));
                let mut c = DataObject::new();
                c.put_string("check", "byte-identical");
                c.put_boolean("ok", false);
                c.put_string("detail", &format!("{} {}: differs at character {}", a, aud, at));
                checks.push_object(c);
            }
        }
    }
}
let mut out = DataObject::new();
out.put_string("status", if fails == 0 { "ok" } else { "err" });
out.put_boolean("all_ok", fails == 0);
out.put_int("compared", compared);
out.put_int("failures", fails);
out.put_int("ms", t0.elapsed().as_millis() as i64);
out.put_array("checks", checks);
out
