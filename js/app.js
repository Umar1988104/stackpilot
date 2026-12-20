(function () {
  const $ = id => document.getElementById(id);
  const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");

  // Planner (Stage 4)
  const range = $("budget"); let budgetSet = false;
  const EX = ["Website for my coaching center, ₹0, beginner", "Poster and reel for a college fest, free only, urgent", "Team of 4 beginners, ₹0, startup website and a pitch deck"];
  const EMPTY = '<p class="note">Nothing planned yet. Describe a goal in the search bar, or try one of these:</p><div class="row">' + EX.map(x => `<button type="button" class="chip" data-ex="${x}">${x}</button>`).join("") + "</div>";
  $("plan-body").innerHTML = EMPTY;
  const sync = () => { range.style.setProperty("--p", range.value / 30 + "%"); $("budget-out").textContent = budgetSet ? inr(range.value) + " / month" : "Not set"; };
  async function build(fresh) {
    if (!last || !last.goals.length) { $("plan-body").innerHTML = EMPTY; $("pseg").hidden = true; window.SP.tab("plan", "chain"); window.SP.ui.showRecs({ goals: [] }); window.SP.state = { plans: [] }; if (window.SP.team) window.SP.team.onPlan(null); return; }
    const { tools, flows } = await window.SP.ui.data();
    const budget = budgetSet ? +range.value : last.budget;
    const ctx = { budget, skill: last.skill, urgency: last.urgency, privacy: last.privacy, offline: last.offline, platform: last.platform, platName: last.platformName };
    const plans = last.goals.map(g => { const f = flows.find(x => x.id === g.id); const cg = Object.assign({}, ctx, { goal: g.id }); return { flow: f, ctx: cg, res: window.SP.genetic.plan(f, tools, cg) }; });
    $("plan-body").innerHTML = plans.map(p => window.SP.flowchart.render(p.res, p.flow)).join("");
    $("pseg").hidden = false; window.SP.state = { plans, parse: last, budget }; if (window.SP.team) window.SP.team.onPlan(last, fresh);
    document.dispatchEvent(new CustomEvent("sp:planned"));
    window.SP.ui.showRecs(Object.assign({}, last, { budget }));
  }
  document.addEventListener("sp:learned", () => build());
  let tmr; range.addEventListener("input", () => { budgetSet = true; sync(); clearTimeout(tmr); tmr = setTimeout(build, 60); });
  $("plan-body").addEventListener("click", e => { const b = e.target.closest("[data-ex]"); if (b) { dropShare(); $("goal-input").value = b.dataset.ex; window.SP.go("plan"); understand(b.dataset.ex); } });
  $("start").addEventListener("click", e => { e.preventDefault(); window.SP.go("plan"); $("goal-input").focus(); });
  sync();

  // Smart search (Stage 2)
  let last = null;
  async function understand(text, force) {
    const r = await window.SP.parser.parse(force ? text + " " + force : text);
    const pf = window.SP.prefs ? window.SP.prefs.get() : {}; r.fromProfile = [];
    if (!r.skill && pf.skill) { r.skill = pf.skill; r.fromProfile.push("skill"); }
    if (r.budget == null && pf.budget != null) { r.budget = pf.budget; r.fromProfile.push("budget"); }
    last = r;
    $("und-quote").textContent = "“" + text + "”";
    const chip = (t, c) => `<span class="uc ${c || ""}">${t}</span>`;
    let h = r.goals.map((g, k) => chip((k ? "Also: " : "Goal: ") + g.name, k ? "" : "main")).join("");
    if (!r.goals.length) h += chip("I could not tell what you want to build. Pick one below.", "none");
    else if (!r.confident && r.goals.length > 1) h += chip("Several goals found. Remove what you do not need below.", "none");
    if (r.budget != null) h += chip("Budget " + inr(r.budget) + (r.budget === 0 ? " (free only)" : "") + (r.fromProfile.includes("budget") ? " (your usual)" : ""));
    if (r.team) h += chip(r.team === 1 ? "Working solo" : "Team of " + r.team);
    if (r.skill) h += chip("Skill: " + r.skill + (r.fromProfile.includes("skill") ? " (your usual)" : ""));
    if (r.urgency) h += chip("Urgent");
    if (r.privacy) h += chip("Private data");
    if (r.offline) h += chip("Needs offline");
    if (r.platform) h += chip("Platform: " + r.platformName);
    if (r.budget == null && !r.team && !r.skill) h += chip("No limits found. You can add things like ₹500, team of 3, beginner.", "none");
    $("und-chips").innerHTML = h;
    $("und-fix").textContent = r.fixes.length ? "Fixed spelling: " + r.fixes.map(f => "“" + f[0] + "” to “" + f[1] + "”").join(", ") + "." : "";
    budgetSet = r.budget != null; if (budgetSet) range.value = Math.min(3000, Math.round(r.budget / 100) * 100); sync();
    $("goal-echo").textContent = "“" + text.slice(0, 60) + "”";
    $("goal-note").textContent = "Understood. Your toolchain and ranked tools are right below.";
    build(true);
    $("und-apply").disabled = !r.goals.length;
    const u = $("understood"); u.hidden = false; u.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  fetch("data/flows.json").then(r => r.json()).then(d => {
    $("und-pick").innerHTML = d.flows.map(f => `<button type="button" class="chip" data-force="${f.keywords[0]}">${f.name}</button>`).join("");
  });
  $("und-pick").addEventListener("click", e => { const b = e.target.closest("[data-force]"); if (b && last) understand(last.text, b.dataset.force); });
  $("und-close").addEventListener("click", () => { $("understood").hidden = true; });
  $("und-apply").addEventListener("click", () => {
    if (!last || !last.goals.length) return;
    window.SP.ui.apply({ cats: last.cats, free: last.budget === 0, skill: last.skill || "", plat: last.platform || "", tpl: last.goals.length === 1 ? last.goals[0].id : "" });
    window.SP.go("library");
  });
  $("goal-form").addEventListener("submit", e => {
    e.preventDefault(); const v = $("goal-input").value.trim();
    if (!v) { $("goal-note").textContent = "Type a goal first, for example: Website for my coaching center with ₹0"; return; }
    dropShare(); window.SP.go("plan"); understand(v);
  });

  // Used by saved stacks and share links: run a goal, optionally with the slider budget
  const dropShare = () => { if (/^#\/plan\//.test(location.hash)) history.replaceState(null, "", "#/plan"); };
  window.SP.run = async (text, budget, keep) => {
    if (!keep) dropShare();
    $("goal-input").value = text; window.SP.go("plan"); await understand(text);
    if (budget != null) { budgetSet = true; range.value = Math.min(3000, Math.round(budget / 100) * 100); sync(); build(); }
  };
  document.addEventListener("sp:beginner", () => build());

  // Roadmap
  const S = ["Foundation","Catalog","Smart search","Fuzzy engine","Planner","Trust","Team mode","Neural","Brain View","Extras","Android","Polish"];
  $("stage-list").innerHTML = S.map((s, i) => `<li class="${i < 9 ? "done" : i === 9 ? "now" : ""}">${s}</li>`).join("");

  // Self-check
  const checks = [
    ["App shell loaded", async () => ({ ok: true, d: "Page and styles are running" })],
    ["Engine modules present", async () => { const m = ["parser","fuzzy","genetic","neural","flowchart","ui"].filter(n => !(window.SP && window.SP[n])); return { ok: !m.length, d: m.length ? "Missing: " + m.join(", ") : "6 of 6 modules" }; }],
    ["Catalog and flow files reachable", async () => { const a = await (await fetch("data/tools.json")).json(), b = await (await fetch("data/flows.json")).json(); return { ok: Array.isArray(a.tools) && Array.isArray(b.flows), d: a.tools.length + " tools, " + b.flows.length + " templates" }; }],
    ["Offline cache active", async () => { if (!("serviceWorker" in navigator)) return { ok: false, d: "Not supported in this browser" }; const r = await navigator.serviceWorker.ready; return { ok: !!r.active, d: "Works offline after this load" }; }]
  ];
  $("health").innerHTML = checks.map((c, i) => `<li id="c${i}"><span class="mark">…</span><span>${c[0]}<small>Checking</small></span></li>`).join("");
  async function runChecks() {
    for (let i = 0; i < checks.length; i++) {
      let r; try { r = await checks[i][1](); } catch (e) { r = { ok: false, d: e.message }; }
      const li = $("c" + i); li.className = r.ok ? "ok" : "bad";
      li.querySelector(".mark").textContent = r.ok ? "✓" : "✗"; li.querySelector("small").textContent = r.d;
    }
  }

  // Service worker, update banner, install
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        const reg = await navigator.serviceWorker.register("sw.js");
        reg.addEventListener("updatefound", () => { const nw = reg.installing; nw && nw.addEventListener("statechange", () => { if (nw.state === "installed" && navigator.serviceWorker.controller) { $("update-banner").hidden = false; $("update-btn").onclick = () => nw.postMessage("SKIP_WAITING"); } }); });
        navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.type === "VERSION") $("version-line").textContent = "Version " + e.data.version; });
        const ask = () => navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage("GET_VERSION");
        ask(); navigator.serviceWorker.ready.then(ask);
      } catch (e) {}
      runChecks();
    });
    let rl = false; navigator.serviceWorker.addEventListener("controllerchange", () => { if (!rl) { rl = true; location.reload(); } });
  } else runChecks();
  let dp; window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); dp = e; $("install-btn").hidden = false; });
  $("install-btn").addEventListener("click", async () => { if (!dp) return; dp.prompt(); await dp.userChoice; dp = null; $("install-btn").hidden = true; });
})();
