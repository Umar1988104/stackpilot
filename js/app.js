(function () {
  const $ = id => document.getElementById(id);
  const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");

  // ---- Sample data (fictional tools, only for the preview) ----
  const D = [
    ["Idea",    [["Notebook Lite",0,88],["MindCanvas",299,92],["ThinkDesk Pro",799,95]]],
    ["Design",  [["PixelFree",0,74],["Frameo",499,90],["Studio Prime",1299,94]]],
    ["Content", [["DraftPad",0,70],["Wordsmith",399,86],["Scribe Pro",899,91]]],
    ["Code",    [["OpenEditor",0,93],["CodePilot",799,81],["Forge IDE",1499,85]]],
    ["Hosting", [["PagesHost",0,90],["CloudNest",299,92],["EdgeBox",999,95]]],
    ["Launch",  [["LaunchKit Free",0,72],["Beacon",299,85],["Orbit Promo",799,88]]]
  ];
  const flow = $("flow"), range = $("budget");
  flow.innerHTML = D.map((s, i) =>
    `<div class="node" style="--d:${i * 90}ms"><small>${s[0]}</small><b>–</b><span class="price"></span>
     <svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" class="bg"/><circle cx="18" cy="18" r="15.5" class="fg"/><text x="18" y="22">0</text></svg></div>`).join("");
  const nodes = [...flow.children], shown = [];

  function tween(el, to, fmt) {
    const from = +el.dataset.v || 0, t0 = performance.now(); el.dataset.v = to;
    (function f(t) {
      const k = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  function plan() {
    const budget = +range.value, cap = budget / D.length;
    range.style.setProperty("--p", (budget / 3000 * 100) + "%");
    $("budget-out").textContent = inr(budget) + " / month";
    let cost = 0, trust = 0;
    D.forEach((s, i) => {
      const ok = s[1].filter(o => o[1] <= cap);
      const pick = ok.reduce((a, b) => b[2] > a[2] ? b : a, ok[0]);
      const n = nodes[i];
      if (shown[i] !== pick[0]) {
        const b = n.querySelector("b"); b.textContent = pick[0];
        n.classList.remove("swap"); void n.offsetWidth; n.classList.add("swap"); shown[i] = pick[0];
      }
      n.querySelector(".price").textContent = pick[1] ? inr(pick[1]) + " / month" : "Free";
      const fg = n.querySelector(".fg");
      fg.style.strokeDashoffset = 97.4 * (1 - pick[2] / 100);
      fg.style.stroke = pick[2] >= 85 ? "var(--green)" : pick[2] >= 75 ? "var(--amber)" : "#ff9f0a";
      n.querySelector("text").textContent = pick[2];
      cost += pick[1]; trust += pick[2];
    });
    tween($("s-cost"), cost, inr);
    tween($("s-trust"), trust / D.length, v => Math.round(v));
  }
  range.addEventListener("input", plan);
  plan();
  const play = () => { flow.classList.remove("in"); void flow.offsetWidth; flow.classList.add("in"); };

  // ---- Goal box (placeholder until the real parser in Stage 2) ----
  const goals = ["Website for my coaching center with ₹0", "Startup site and pitch deck, team of 4, ₹1500", "Poster and reel for a college fest, free only"];
  $("chips").innerHTML = goals.map(g => `<button type="button" class="chip">${g}</button>`).join("");
  function run(text) {
    const m = text.match(/₹\s?(\d[\d,]*)/);
    if (m) range.value = Math.min(3000, Math.round(+m[1].replace(/,/g, "") / 100) * 100);
    else if (/free/i.test(text)) range.value = 0;
    plan();
    $("goal-note").textContent = "Showing a sample plan. The real goal parser arrives in Stage 2.";
    $("plan").scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(play, 350);
  }
  $("chips").addEventListener("click", e => { if (e.target.classList.contains("chip")) { $("goal-input").value = e.target.textContent; run(e.target.textContent); } });
  $("goal-form").addEventListener("submit", e => {
    e.preventDefault(); const v = $("goal-input").value.trim();
    v ? run(v) : ($("goal-note").textContent = "Type a goal first, or tap one of the examples.");
  });

  // ---- Motion: reveal on scroll, spotlight under the pointer ----
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { threshold: .15 });
  document.querySelectorAll(".rv").forEach(el => io.observe(el));
  io.observe(flow);
  document.addEventListener("pointermove", e => {
    const g = e.target.closest && e.target.closest("[data-spot]"); if (!g) return;
    const r = g.getBoundingClientRect(); g.style.setProperty("--mx", (e.clientX - r.left) + "px"); g.style.setProperty("--my", (e.clientY - r.top) + "px");
  });

  // ---- Roadmap ----
  const S = [["Foundation","Repo, live URL, app shell"],["Catalog and data","The first 40 tools"],["Smart search","Understands a typed goal"],["Fuzzy engine","Ranked tools per step"],["Flowchart and planner","Live re-optimizing plan"],["Trust and compatibility","Data safety, handoff warnings"],["Team mode","Tasks split by skill"],["Neural learning","Improves with feedback"],["Brain View","See the engine think"],["Extras","Compare, what-if, export"],["Android app","APK with auto-update"],["Polish","120 tools, interview-ready"]];
  $("stage-list").innerHTML = S.map((s, i) =>
    `<li class="st ${i === 0 ? "now" : i === 1 ? "next" : ""}"><span class="n">${i}</span><b>${s[0]}</b><small>${s[1]}</small><em>${i === 0 ? "Live" : i === 1 ? "Up next" : "Planned"}</em></li>`).join("");

  // ---- Self-check ----
  const checks = [
    ["App shell loaded", async () => ({ ok: true, d: "Page and styles are running" })],
    ["Engine modules present", async () => { const m = ["parser","fuzzy","genetic","neural","flowchart","ui"].filter(n => !(window.SP && window.SP[n])); return { ok: !m.length, d: m.length ? "Missing: " + m.join(", ") : "6 of 6 modules" }; }],
    ["Catalog file reachable", async () => { const d = await (await fetch("data/tools.json")).json(); return { ok: Array.isArray(d.tools), d: d.tools.length + " tools (Stage 1 adds 40)" }; }],
    ["Flow templates reachable", async () => { const d = await (await fetch("data/flows.json")).json(); return { ok: Array.isArray(d.flows), d: d.flows.length + " templates (Stage 1 adds 6)" }; }],
    ["Offline cache active", async () => { if (!("serviceWorker" in navigator)) return { ok: false, d: "Not supported in this browser" }; const r = await navigator.serviceWorker.ready; return { ok: !!r.active, d: "Works offline after this load" }; }]
  ];
  $("health").innerHTML = checks.map((c, i) => `<li id="c${i}"><span class="mark">…</span><span>${c[0]}<small>Checking</small></span></li>`).join("");
  async function runChecks() {
    for (let i = 0; i < checks.length; i++) {
      let r; try { r = await checks[i][1](); } catch (e) { r = { ok: false, d: e.message }; }
      const li = $("c" + i); li.className = r.ok ? "ok" : "bad";
      li.querySelector(".mark").textContent = r.ok ? "✓" : "✗"; li.querySelector("small").textContent = r.d;
      await new Promise(r => setTimeout(r, 140));
    }
  }

  // ---- Service worker, update banner, install ----
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        const reg = await navigator.serviceWorker.register("sw.js");
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          nw && nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) { $("update-banner").hidden = false; $("update-btn").onclick = () => nw.postMessage("SKIP_WAITING"); }
          });
        });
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
