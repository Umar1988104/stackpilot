(function () {
  const $ = id => document.getElementById(id);
  const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");

  // Sample data: fictional tools, only for the preview
  const D = [
    ["Idea",[["Notebook Lite",0,88],["MindCanvas",299,92],["ThinkDesk Pro",799,95]]],
    ["Design",[["PixelFree",0,74],["Frameo",499,90],["Studio Prime",1299,94]]],
    ["Content",[["DraftPad",0,70],["Wordsmith",399,86],["Scribe Pro",899,91]]],
    ["Code",[["OpenEditor",0,93],["CodePilot",799,81],["Forge IDE",1499,85]]],
    ["Hosting",[["PagesHost",0,90],["CloudNest",299,92],["EdgeBox",999,95]]],
    ["Launch",[["LaunchKit Free",0,72],["Beacon",299,85],["Orbit Promo",799,88]]]
  ];
  const flow = $("flow"), range = $("budget");
  flow.innerHTML = D.map((s, i) => `<div class="node" style="--d:${i * 70}ms"><small>${s[0]}</small><b></b><span class="price"></span><div class="ring"></div></div>`).join("");
  const nodes = [...flow.children];

  function plan() {
    const budget = +range.value, cap = budget / D.length;
    range.style.setProperty("--p", budget / 30 + "%");
    $("budget-out").textContent = inr(budget) + " / month";
    let cost = 0, trust = 0;
    D.forEach((s, i) => {
      const ok = s[1].filter(o => o[1] <= cap), p = ok.reduce((a, b) => b[2] > a[2] ? b : a, ok[0]), n = nodes[i];
      n.querySelector("b").textContent = p[0];
      n.querySelector(".price").textContent = p[1] ? inr(p[1]) + " / month" : "Free";
      const r = n.querySelector(".ring"); r.dataset.n = p[2]; r.style.setProperty("--p", p[2]);
      r.style.setProperty("--c", p[2] >= 85 ? "#22a06b" : p[2] >= 75 ? "#e0a100" : "#e8741a");
      cost += p[1]; trust += p[2];
    });
    $("s-cost").textContent = inr(cost); $("s-trust").textContent = Math.round(trust / D.length);
  }
  range.addEventListener("input", plan); plan();

  // Goal box (placeholder until the real parser in Stage 2)
  $("goal-form").addEventListener("submit", e => {
    e.preventDefault(); const v = $("goal-input").value.trim();
    if (!v) { $("goal-note").textContent = "Type a goal first, for example: Website for my coaching center with ₹0"; return; }
    const m = v.match(/₹\s?(\d[\d,]*)/);
    if (m) range.value = Math.min(3000, Math.round(+m[1].replace(/,/g, "") / 100) * 100); else if (/free/i.test(v)) range.value = 0;
    plan(); $("goal-echo").textContent = "“" + v.slice(0, 60) + "”";
    $("goal-note").textContent = "Showing a sample plan. The real goal parser arrives in Stage 2.";
    $("plan").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // Reveal the plan when it scrolls into view
  new IntersectionObserver((es, o) => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); o.unobserve(x.target); } }), { threshold: .2 }).observe(flow);

  // Roadmap
  const S = ["Foundation","Catalog","Smart search","Fuzzy engine","Planner","Trust","Team mode","Neural","Brain View","Extras","Android","Polish"];
  $("stage-list").innerHTML = S.map((s, i) => `<li class="${i < 1 ? "done" : i === 1 ? "now" : ""}">${s}</li>`).join("");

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
