// Every node as the focus; budgets 800 / 2000 / 6000; both audiences; with
// no story and with a 5-deep one. md never exceeds the budget, used counts
// it exactly, the card is always there, and md lists exactly the JSON items.
let t0 = std::time::Instant::now();
let mut cx = Ctx::new(load_all(), Viewer { admin: true, groups: vec![] });
let addrs: Vec<String> = cx.g.order.clone();
let mut checks = DataArray::new();
let (mut packs, mut fails, mut tightest) = (0i64, 0i64, 0.0f64);
let mut add = |ok: bool, detail: String, fails: &mut i64| {
    if ok { return; }
    *fails += 1;
    if *fails <= 25 {
        let mut c = DataObject::new();
        c.put_string("check", "pack within budget, card present, md matches JSON");
        c.put_boolean("ok", false);
        c.put_string("detail", &detail);
        checks.push_object(c);
    }
};
let n = addrs.len();
for (i, a) in addrs.iter().enumerate() {
    let story: Vec<String> = (1..=5).map(|j| addrs[(i + j * 7) % n].clone()).collect();
    let story = story.join(",");
    for b in [800i64, 2000, 6000] {
        for aud in ["plain", "technical"] {
            for s in ["", story.as_str()] {
                let p = cx.pack(a, s, b, aud);
                packs += 1;
                if sget(&p, "status") != "ok" { add(false, format!("{} b={} {}: {}", a, b, aud, sget(&p, "msg")), &mut fails); continue; }
                let md = sget(&p, "md");
                let used = md.chars().count() as i64;
                let r = used as f64 / b as f64;
                if r > tightest { tightest = r; }
                add(used <= b, format!("{} b={} {} stack={}: md {} chars", a, b, aud, !s.is_empty(), used), &mut fails);
                add(p.get_int("used") == used, format!("{}: used {} but md has {}", a, p.get_int("used"), used), &mut fails);
                add(md.starts_with("# Focus: "), format!("{} b={} {}: no card", a, b, aud), &mut fails);
                // one md line per listed item (sections are separated by headers)
                let mut items = 0i64;
                for k in ["actions", "notes", "related", "docs", "changes", "history"] { items += p.get_array(k).len() as i64; }
                let heads = ["Actions", "What you can do here", "Memory notes", "What the memory says", "Related, by pull", "Related", "Docs",
                             "Changed in the last 30 days", "Changed lately", "Earlier focus", "From what you looked at before"];
                let at = heads.iter().filter_map(|h| md.find(&format!("\n\n## {}\n", h))).min().unwrap_or(md.len());
                let after_card = md[at..].to_string();
                let lines = after_card.lines().filter(|l| !l.is_empty() && !l.starts_with("## ")).count() as i64;
                add(items == lines, format!("{} b={} {} stack={}: {} items in JSON, {} lines in md", a, b, aud, !s.is_empty(), items, lines), &mut fails);
            }
        }
    }
}
let mut out = DataObject::new();
out.put_string("status", if fails == 0 { "ok" } else { "err" });
out.put_boolean("all_ok", fails == 0);
out.put_int("nodes", n as i64);
out.put_int("packs", packs);
out.put_int("failures", fails);
out.put_float("tightest", (tightest * 1000.0).round() / 1000.0);
out.put_int("ms", t0.elapsed().as_millis() as i64);
out.put_array("checks", checks);
out
