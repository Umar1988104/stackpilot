(function () {
  const STAGES = [
    ["Foundation", "Repo, live URL, app shell"],
    ["Catalog and data", "tools.json and the first 40 tools"],
    ["Smart search", "Understands a typed goal"],
    ["Fuzzy engine", "Ranked tools per step"],
    ["Flowchart and genetic planner", "Live re-optimizing plan"],
    ["Trust score and compatibility", "Data safety, handoff warnings"],
    ["Team mode", "Tasks split by skill"],
    ["Neural learning", "Improves with feedback"],
    ["Brain View", "See the engine think"],
    ["Extras", "Compare, what-if, export"],
    ["Android app", "APK with auto-update"],
    ["Catalog to 120 and polish", "Interview-ready"]
  ];
  const CURRENT = 0;

  const $ = id => document.getElementById(id);

  // Roadmap list
  $("stages").innerHTML = STAGES.map((s, i) =>
    `<li class="${i < CURRENT ? "done" : i === CURRENT ? "now" : ""}"><span class="dot"></span><span>Stage ${i}: ${s[0]}<small>${s[1]}</small></span></li>`
  ).join("");

  // Goal box placeholder
  $("goal-form").addEventListener("submit", e => {
    e.preventDefault();
    const v = $("goal-input").value.trim();
    $("goal-note").textContent = v
      ? `Got it: "${v}". The goal parser is built in Stage 2, so nothing is planned yet.`
      : "Type a goal first, for example: Website for my coaching center with ₹0.";
  });

  // Self-check panel
  const checks = [
    { id: "shell", label: "App shell loaded", run: async () => ({ ok: true }) },
    { id: "scripts", label: "Engine modules present", run: async () => {
        const need = ["parser", "fuzzy", "genetic", "neural", "flowchart", "ui"];
        const miss = need.filter(n => !(window.SP && window.SP[n]));
        return { ok: !miss.length, detail: miss.length ? "Missing: " + miss.join(", ") : "6 of 6 modules" };
    }},
    { id: "tools", label: "Catalog file reachable", run: async () => {
        const d = await (await fetch("data/tools.json")).json();
        return { ok: Array.isArray(d.tools), detail: d.tools.length + " tools (Stage 1 adds the first 40)" };
    }},
    { id: "flows", label: "Flow templates reachable", run: async () => {
        const d = await (await fetch("data/flows.json")).json();
        return { ok: Array.isArray(d.flows), detail: d.flows.length + " templates (Stage 1 adds 6)" };
    }},
    { id: "sw", label: "Offline cache active", run: async () => {
        if (!("serviceWorker" in navigator)) return { ok: false, detail: "Service workers are not supported here" };
        const reg = await navigator.serviceWorker.ready;
        return { ok: !!reg.active, detail: "Works offline after this first load" };
    }}
  ];

  $("health").innerHTML = checks.map(c =>
    `<li id="chk-${c.id}" class="wait"><span class="mark">…</span><span>${c.label}<small>Checking</small></span></li>`
  ).join("");

  async function runChecks() {
    for (const c of checks) {
      const li = $("chk-" + c.id);
      let r;
      try { r = await c.run(); } catch (err) { r = { ok: false, detail: err.message }; }
      li.className = r.ok ? "ok" : "bad";
      li.querySelector(".mark").textContent = r.ok ? "✓" : "✗";
      li.querySelector("small").textContent = r.detail || (r.ok ? "OK" : "Failed");
    }
  }

  // Service worker, update banner, install button
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        const reg = await navigator.serviceWorker.register("sw.js");
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          nw && nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              $("update-banner").hidden = false;
              $("update-btn").onclick = () => nw.postMessage("SKIP_WAITING");
            }
          });
        });
        navigator.serviceWorker.addEventListener("message", e => {
          if (e.data && e.data.type === "VERSION") $("version-line").textContent = "Version " + e.data.version;
        });
        const ask = () => navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage("GET_VERSION");
        ask(); navigator.serviceWorker.ready.then(ask);
      } catch (err) { /* shown in self-check */ }
      runChecks();
    });
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return; reloaded = true; location.reload();
    });
  } else { runChecks(); }

  let deferred;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); deferred = e; $("install-btn").hidden = false;
  });
  $("install-btn").addEventListener("click", async () => {
    if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("install-btn").hidden = true;
  });
})();
