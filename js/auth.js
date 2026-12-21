// Accounts and roles (Stage 10). If data/site.json has no Supabase settings this stays off and the site works exactly as before.
// Note: the browser can only HIDE things. The real protection is the database rules in supabase/schema.sql.
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CATS = ["design", "writing", "coding", "presentations", "video-audio", "research", "data-automation", "hosting"];
  const ROLE = { guest: "Guest", member: "Member", partner: "Partner", admin: "Admin" };
  const A = window.SP.auth = {
    enabled: false, ready: false, user: null, role: "guest", aal: "aal1", client: null, prompted: false,
    isAdmin() { return A.enabled ? A.role === "admin" && A.aal === "aal2" : !!(window.SP.prefs && window.SP.prefs.get().adv); }
  };
  const toast = (m, k) => window.SP.toast && window.SP.toast(m, k);
  const fire = () => document.dispatchEvent(new CustomEvent("sp:auth"));

  // ---------- sign-in dialog ----------
  let state = "form", ctx = {}, lastFocus = null;
  function paint() {
    const box = $("authbox"), err = ctx.error ? `<p class="aerr" role="alert">${esc(ctx.error)}</p>` : "";
    const x = '<button type="button" class="chip sm aclose" data-a="close" aria-label="Close">Close</button>';
    if (state === "form") box.innerHTML = `${x}<h2 id="authttl">Sign in or create an account</h2><p class="note">Free. We email you a one-time link, so there is no password to remember or lose.</p>
      <form id="auth-form" novalidate><label class="sr" for="auth-email">Email address</label><input id="auth-email" type="email" autocomplete="email" placeholder="you@example.com" required value="${esc(ctx.email || "")}">${err}<button class="btn dark" type="submit">Email me a sign-in link</button></form>
      <p class="note">By continuing you agree to the <a href="terms.html">Terms</a> and the <a href="privacy.html">Privacy Policy</a>. Your goals and plans stay on your device unless a feature says it syncs them.</p>`;
    else if (state === "sent") box.innerHTML = `${x}<h2 id="authttl">Check your inbox</h2><p>We sent a sign-in link to <b>${esc(ctx.email)}</b>. Open it on this device. It works once and expires soon.</p><p class="note">Nothing arrived? Check spam, or <button type="button" class="linkbtn" data-a="again">use a different email</button>.</p>`;
    else if (state === "mfa-enroll") box.innerHTML = `${x}<h2 id="authttl">Set up two-step sign-in</h2><p class="note">Admin accounts must use an authenticator app. Scan this code with it, then type the 6-digit code it shows.</p>
      ${ctx.qr && /^data:image\//.test(ctx.qr) ? `<img class="qr" src="${esc(ctx.qr)}" alt="QR code for your authenticator app">` : ""}<p class="note">Cannot scan? Enter this key by hand: <code>${esc(ctx.secret || "")}</code></p>
      <form id="auth-form" novalidate><label class="sr" for="auth-code">6-digit code</label><input id="auth-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456">${err}<button class="btn dark" type="submit">Confirm</button></form>`;
    else if (state === "mfa-verify") box.innerHTML = `${x}<h2 id="authttl">Two-step sign-in</h2><p class="note">Enter the 6-digit code from your authenticator app to unlock admin tools.</p>
      <form id="auth-form" novalidate><label class="sr" for="auth-code">6-digit code</label><input id="auth-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456">${err}<button class="btn dark" type="submit">Unlock</button></form>`;
  }
  function open(s, c) { state = s; ctx = c || {}; paint(); lastFocus = document.activeElement; $("authdlg").hidden = false; const f = $("authbox").querySelector("input"); if (f) f.focus(); }
  function close() { if ($("authdlg").hidden) return; $("authdlg").hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  A.openSignIn = () => open("form");

  $("authdlg").addEventListener("click", e => { if (e.target.id === "authdlg" || e.target.closest('[data-a="close"]')) close(); if (e.target.closest('[data-a="again"]')) open("form"); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  $("signin-btn").addEventListener("click", A.openSignIn);
  $("authbox").addEventListener("submit", async e => {
    e.preventDefault(); const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      if (state === "form") {
        const email = $("auth-email").value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) { ctx = { email, error: "Please enter a valid email address." }; paint(); return; }
        const r = await A.client.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
        if (r.error) { ctx = { email, error: "We could not send the link. " + (r.error.message || "Try again in a minute.") }; paint(); return; }
        open("sent", { email });
      } else {
        const code = $("auth-code").value.replace(/\D/g, "");
        if (code.length !== 6) { ctx.error = "Enter the 6 digits from your app."; paint(); return; }
        const r = await A.client.auth.mfa.challengeAndVerify({ factorId: ctx.factorId, code });
        if (r.error) { ctx.error = "That code did not work. Try the next one."; paint(); return; }
        await refresh(); close(); toast("Two-step sign-in confirmed");
      }
    } finally { const b = $("authbox").querySelector("button[type=submit]"); if (b) b.disabled = false; }
  });

  async function startMfa() {
    const f = await A.client.auth.mfa.listFactors(), v = f.data && f.data.totp && f.data.totp[0];
    if (v) return open("mfa-verify", { factorId: v.id });
    const r = await A.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "StackPilot " + Date.now() });
    if (r.error) return toast("Could not start two-step setup", "bad");
    open("mfa-enroll", { factorId: r.data.id, qr: r.data.totp.qr_code, secret: r.data.totp.secret });
  }
  A.startMfa = startMfa;

  // ---------- session, role, and the parts of the page that depend on them ----------
  function render() {
    const b = document.body.classList;
    ["guest", "member", "partner", "admin"].forEach(r => b.toggle("role-" + r, A.role === r)); b.toggle("aal2", A.aal === "aal2");
    $("signin-btn").hidden = !(A.enabled && !A.user);
    const c = $("pf-account"); if (!c) return; c.hidden = !A.enabled;
    if (!A.enabled) return;
    if (!A.user) c.innerHTML = `<h2>Account</h2><p class="note">You are browsing as a guest. Everything public works without an account. A free account is for upcoming member features such as synced saves, reviews and alerts.</p><div class="cta"><button type="button" class="btn dark" id="acc-in">Sign in or create an account</button></div>`;
    else c.innerHTML = `<h2>Account</h2><div class="accrow"><div><b>${esc(A.user.email || "Signed in")}</b><small>Signed in</small></div><span class="rolepill r-${esc(A.role)}">${esc(ROLE[A.role] || "Member")}</span></div>
      ${A.role === "admin" ? (A.aal === "aal2" ? '<p class="okmsg">Admin session active. Two-step sign-in confirmed.</p>' : '<p class="notice">Admin tools stay locked until you finish two-step sign-in.</p><div class="cta"><button type="button" class="btn dark" id="acc-mfa">Finish two-step sign-in</button></div>') : ""}
      <div class="cta"><button type="button" class="ghost" id="acc-out">Sign out</button></div>`;
  }
  document.addEventListener("click", e => {
    if (e.target.id === "acc-in") A.openSignIn();
    if (e.target.id === "acc-out") A.client.auth.signOut().then(() => { toast("Signed out"); });
    if (e.target.id === "acc-mfa") startMfa();
  });
  async function refresh() {
    const s = await A.client.auth.getSession(), session = s.data && s.data.session;
    A.user = session ? session.user : null; A.role = "guest"; A.aal = "aal1";
    if (A.user) {
      const p = await A.client.from("profiles").select("role,display_name").eq("id", A.user.id).single();
      A.role = p.data && ROLE[p.data.role] ? p.data.role : "member"; A.displayName = p.data && p.data.display_name;
      const l = await A.client.auth.mfa.getAuthenticatorAssuranceLevel(); A.aal = l.data && l.data.currentLevel ? l.data.currentLevel : "aal1";
    }
    A.ready = true; render(); fire();
    if (A.role === "admin" && A.aal !== "aal2" && !A.prompted) { A.prompted = true; startMfa(); }
  }

  // ---------- catalog: base file plus approved partner listings ----------
  const arr = (v, fb) => Array.isArray(v) ? v.filter(x => typeof x === "string").slice(0, 12) : fb;
  function clean(row) {
    const d = row.data || {}; if (!/^https:\/\/[^\s<>"]+$/.test(d.url || "") || !CATS.includes(d.category) || !/^[a-z0-9-]{2,40}$/.test(row.id)) return null;
    const t = { id: row.id, name: String(d.name || row.id).slice(0, 60), category: d.category, description: String(d.description || "").slice(0, 300), url: d.url,
      tasks: arr(d.tasks, [String(d.name || row.id).slice(0, 60)]), platforms: arr(d.platforms, []).filter(p => ["web", "win", "mac", "lin", "and", "ios"].includes(p)),
      skill: ["beginner", "intermediate", "expert"].includes(d.skill) ? d.skill : "intermediate", model: ["open-source", "free", "freemium", "paid"].includes(d.model) ? d.model : "freemium",
      exports: arr(d.exports, []), imports: arr(d.imports, []), collab: ["realtime", "async", "solo"].includes(d.collab) ? d.collab : "async", status: "partner", lastVerified: null, trustScore: null, source: "partner" };
    if (!row.owner_id) { ["trustScore", "trustBreakdown", "claims", "status", "lastVerified", "dataSafety", "notFound"].forEach(k => { if (d[k] !== undefined) t[k] = d[k]; }); t.source = "admin"; }   // admin-written rows may carry verified trust data
    return t;
  }
  A.mergeCatalog = async base => {
    await A.cfg; if (!A.client) return base;
    try {
      const r = await Promise.race([A.client.from("tools").select("id,data,owner_id").eq("status", "published"), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 4000))]);
      if (r.error || !Array.isArray(r.data)) return base;
      const map = new Map(base.map(t => [t.id, t])); r.data.map(clean).filter(Boolean).forEach(t => map.set(t.id, Object.assign({}, map.get(t.id) || {}, t)));
      return [...map.values()];
    } catch (e) { return base; }
  };

  // ---------- start ----------
  A.cfg = window.SP.site.then(cfg => new Promise(resolve => {
    const off = () => { A.ready = true; render(); fire(); resolve(); };
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return off();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(cfg.supabaseUrl)) { console.warn("StackPilot: supabaseUrl in data/site.json is not a valid Supabase address."); return off(); }
    A.enabled = true; document.body.classList.add("accounts");
    const s = document.createElement("script"); s.src = "js/vendor/supabase.js";
    s.onerror = () => { A.enabled = false; off(); };
    s.onload = () => {
      A.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      A.client.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });
      resolve(); refresh();
    };
    document.head.appendChild(s);
  }));
})();
