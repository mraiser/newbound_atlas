let mut cx = new_ctx(&nn_sessionid);
let o = cx.pack(&focus, &stack, budget, &audience);
if o.has("md") { o.get_string("md") }
else if o.has("msg") { format!("error: {}", o.get_string("msg")) }
else { "error: no pack".to_string() }
