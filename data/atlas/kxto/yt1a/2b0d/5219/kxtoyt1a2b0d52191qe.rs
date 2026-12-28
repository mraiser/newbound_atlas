// Canaries: the caller's own list, plus every live session id, every
// signed-in user's password, and every config value and timer param under a
// secret-looking key. Packs for every node, both audiences, the largest
// budget: no canary may appear anywhere in any pack's JSON (md included).
// Canary values are never returned, only their kind and where one leaked.
let t0 = std::time::Instant::now();
let mut can: Vec<(String, String)> = Vec::new();
for c in canaries.split(',') { let c = c.trim(); if !c.is_empty() { can.push(("given".to_string(), c.to_string())); } }
let _ = catch_unwind(AssertUnwindSafe(|| {
    let system = DataStore::globals().get_object("system");
    let sessions = system.get_object("sessions");
    for k in sessions.clone().keys() {
        can.push(("session id".to_string(), k.clone()));
        let s = sessions.get_object(&k);
        if s.has("user") && s.get_property("user").is_object() {
            let u = s.get_object("user");
            if u.has("password") { can.push(("password".to_string(), sget(&u, "password"))); }
        }
    }
    secret_values(&system.get_object("config"), 0, "config", &mut can);
    if system.has("timers") { let t = system.get_property("timers"); if t.is_object() { secret_values(&t.object(), 0, "timer param", &mut can); } }
}));
can.retain(|(_, v)| v.chars().count() >= 6);
can.sort();
can.dedup();
let mut checks = DataArray::new();
let mut fails = 0i64;
let mut add = |name: &str, ok: bool, detail: String, fails: &mut i64| {
    if !ok { *fails += 1; }
    if ok || *fails <= 25 {
        let mut c = DataObject::new();
        c.put_string("check", name);
        c.put_boolean("ok", ok);
        c.put_string("detail", &detail);
        checks.push_object(c);
    }
};
// the mask rule itself
for (input, secret) in [
    ("let api_key = \"Zq7mnCanaryValue\";", "Zq7mnCanaryValue"),
    ("\"password\": \"hunter2hunter2\"", "hunter2hunter2"),
    ("token=abc123secretvalue", "abc123secretvalue"),
    ("see https://bob:pa55wordX@example.com/x", "pa55wordX"),
    ("x a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7 y", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7"),
    ("const AUTH: &str = 'q9w8e7r6t5y4';", "q9w8e7r6t5y4"),
] {
    add("mask hides", !mask_text(input).contains(secret), mask_text(input), &mut fails);
}
add("mask is idempotent", mask_text(&mask_text("password=Kx9secretvalue and")) == mask_text("password=Kx9secretvalue and"), mask_text(&mask_text("password=Kx9secretvalue and")), &mut fails);
for plain in ["peerchat.peerchat.send calls flush", "Who can run it: admins. Needs: peer, text.", "claim~8becac7bddd7421f"] {
    add("mask keeps", mask_text(plain) == plain, plain.to_string(), &mut fails);
}
// the sweep
let mut cx = Ctx::new(load_all(), Viewer { admin: true, groups: vec![] });
let addrs: Vec<String> = cx.g.order.clone();
let mut packs = 0i64;
let mut leaks = 0i64;
for a in &addrs {
    for aud in ["plain", "technical"] {
        let p = cx.pack(a, "", 60000, aud).to_string();
        packs += 1;
        for (cls, v) in &can {
            if p.contains(v.as_str()) { leaks += 1; add("no canary in any pack", false, format!("a {} canary is in the {} pack for {}", cls, aud, a), &mut fails); }
        }
    }
}
add("no canary in any pack", leaks == 0, format!("{} packs, {} canaries", packs, can.len()), &mut fails);
let mut kinds = DataObject::new();
for (cls, _) in &can { let n = if kinds.has(cls) { kinds.get_int(cls) } else { 0 }; kinds.put_int(cls, n + 1); }
let mut out = DataObject::new();
out.put_string("status", if fails == 0 { "ok" } else { "err" });
out.put_boolean("all_ok", fails == 0);
out.put_int("packs", packs);
out.put_int("canaries", can.len() as i64);
out.put_object("canary_kinds", kinds);
out.put_int("leaks", leaks);
out.put_int("ms", t0.elapsed().as_millis() as i64);
out.put_array("checks", checks);
out
