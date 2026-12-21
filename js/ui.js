// Stage 1: tool library (search, filters, templates)
window.SP = window.SP || {};
window.SP.ui = { ready: true };
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CATS = { design: "Design", writing: "Writing", coding: "Coding", presentations: "Slides", "video-audio": "Video and audio", research: "Research", "data-automation": "Data and automation", hosting: "Hosting" };
  const PLAT = { web: "Web", win: "Windows", mac: "macOS", lin: "Linux", and: "Android", ios: "iOS" };
  const MODEL = { "open-source": "Open source", free: "Free", freemium: "Free tier", paid: "Paid" };
  const SKILL = ["beginner", "intermediate", "expert"];
  const st = { q: "", cats: new Set(), free: false, skill: "", plat: "", tpl: "" };
  let tools = [], flows = [];

  function chips() {
    $("tpl").innerHTML = '<span class="lab">Goal templates</span>' + flows.map(f => `<button type="button" class="chip${st.tpl === f.id ? " on" : ""}" data-tpl="${f.id}">${esc(f.name)}</button>`).join("");
    $("catchips").innerHTML = '<span class="lab">Categories</span>' + Object.keys(CATS).map(c => `<button type="button" class="chip${st.cats.has(c) ? " on" : ""}" data-cat="${c}">${CATS[c]}</button>`).join("");
  }
  function render() {
    const q = st.q.toLowerCase();
    const list = tools.filter(t =>
      (!q || (t.name + " " + t.description + " " + t.tasks.join(" ")).toLowerCase().includes(q)) &&
      (!st.cats.size || st.cats.has(t.category)) &&
      (!st.free || ["open-source", "free", "freemium"].includes(t.model)) &&
      (!st.skill || SKILL.indexOf(t.skill) <= SKILL.indexOf(st.skill)) &&
      (!st.plat || t.platforms.includes(st.plat)));
    $("lib-count").textContent = `Showing ${list.length} of ${tools.length} tools`;
    $("tgrid").innerHTML = list.length ? list.map(t => `<article class="tl">
      <div class="th"><span class="av">${esc(t.name[0])}</span><div><h3>${esc(t.name)}</h3><small>${CATS[t.category] || esc(t.category)}</small></div><span class="mod ${t.model}">${MODEL[t.model] || ""}</span></div>
      <p>${esc(t.description)}</p>
      <div class="meta">${window.SP.trust.badge(t)}<span>${esc(t.skill)}</span>${t.platforms.map(p => `<span>${PLAT[p] || esc(p)}</span>`).join("")}</div>
      ${window.SP.extras ? window.SP.extras.howto(t) : ""}${window.SP.trust.evidence(t)}
      <footer><span class="dr">${t.status === "verified" ? "Verified " + esc(t.lastVerified) : t.status === "partial" ? "Partly checked " + esc(t.lastVerified) : t.status === "partner" ? "Submitted by the maker" : "Draft, not verified yet"}</span><a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Visit site</a><button type="button" class="chip sm" data-cmp="${t.id}">Compare</button></footer></article>`).join("")
      : '<p class="note">No tools match these filters. Try clearing one.</p>';
  }
  function bind() {
    $("lib-q").addEventListener("input", e => { st.q = e.target.value.trim(); render(); });
    $("lib-free").addEventListener("change", e => { st.free = e.target.checked; render(); });
    $("lib-skill").addEventListener("change", e => { st.skill = e.target.value; render(); });
    $("lib-plat").addEventListener("change", e => { st.plat = e.target.value; render(); });
    $("library").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.cat) { st.tpl = ""; st.cats.has(b.dataset.cat) ? st.cats.delete(b.dataset.cat) : st.cats.add(b.dataset.cat); }
      else if (b.dataset.tpl) {
        if (st.tpl === b.dataset.tpl) { st.tpl = ""; st.cats.clear(); }
        else { st.tpl = b.dataset.tpl; st.cats = new Set(flows.find(f => f.id === st.tpl).steps.map(s => s.category)); }
      } else if (b.id === "lib-clear") { st.q = ""; st.cats.clear(); st.tpl = ""; st.free = false; st.skill = st.plat = ""; $("lib-q").value = ""; $("lib-free").checked = false; $("lib-skill").value = ""; $("lib-plat").value = ""; }
      else return;
      chips(); render();
    });
  }
  window.SP.ui.apply = o => {
    st.q = ""; st.cats = new Set(o.cats || []); st.free = !!o.free; st.skill = o.skill || ""; st.plat = o.plat || ""; st.tpl = o.tpl || "";
    $("lib-q").value = ""; $("lib-free").checked = st.free; $("lib-skill").value = st.skill; $("lib-plat").value = st.plat;
    chips(); render();
  };
  const loadP = Promise.all([fetch("data/tools.json").then(r => r.json()), fetch("data/flows.json").then(r => r.json())]).then(async ([a, b]) => {
    tools = await window.SP.auth.mergeCatalog(a.tools); flows = b.flows; window.SP.neural.init(tools, flows); bind(); chips(); render(); renderLearn();
  }).catch(() => { $("lib-count").textContent = "Could not load the catalog. Check that data/tools.json is uploaded."; });

  // Stage 3: ranked tools for each step of the detected goal(s)
  const card = (x, k, gid) => `<article class="rc"><div class="rh"><span class="rank">${k + 1}</span><h5>${esc(x.tool.name)}</h5><span class="fit ${x.label.split(" ")[0].toLowerCase()}">${x.label} ${x.score}</span></div>
    <div class="meter"><i style="width:${x.score}%"></i></div>${window.SP.trust.badge(x.tool)}
    <ul class="why">${x.pros.slice(0, 2).map(p => `<li class="p">${esc(p)}</li>`).join("")}${x.cons.slice(0, 2).map(p => `<li class="c">${esc(p)}</li>`).join("")}${x.pros.length + x.cons.length ? "" : '<li class="n">No strong signals, so ranked by the basics</li>'}</ul>
    <div class="fb"><span>Did it work?</span><button type="button" class="chip sm${window.SP.neural.vote(x.tool.id, gid) === 1 ? " on" : ""}" data-fb="1" data-tid="${x.tool.id}" data-goal="${gid}" data-base="${x.base}">Worked</button><button type="button" class="chip sm${window.SP.neural.vote(x.tool.id, gid) === 0 ? " on bad" : ""}" data-fb="0" data-tid="${x.tool.id}" data-goal="${gid}" data-base="${x.base}">Didn't work</button></div>
    <details><summary>Rules that fired</summary><ol>${x.fired.map(f => `<li>${esc(f.text)}${f.id === "learned" ? "" : ` <small>strength ${f.w}</small>`}</li>`).join("") || "<li>None. Only the default rule applied.</li>"}</ol></details>
    ${window.SP.extras ? window.SP.extras.howto(x.tool) : ""}
    <a href="${esc(x.tool.url)}" target="_blank" rel="noopener noreferrer">Visit site</a></article>`;
  const ctxBy = {};
  document.addEventListener("sp:beginner", () => { if (tools.length) render(); });
  window.SP.ui.data = () => loadP.then(() => ({ tools, flows }));
  window.SP.ui.showRecs = async r => {
    await loadP; const box = $("recs");
    if (!r.goals.length) { box.hidden = true; return; }
    const ctx = { budget: r.budget, skill: r.skill, urgency: r.urgency, privacy: r.privacy, offline: r.offline, platform: r.platform, platName: r.platformName };
    $("recs-body").innerHTML = r.goals.map(g => {
      const f = flows.find(x => x.id === g.id), gctx = Object.assign({}, ctx, { goal: g.id }); ctxBy[g.id] = gctx;
      return `<h3 class="gh">${esc(f.name)}</h3>` + f.steps.map((s, i) =>
        `<div class="rstep"><h4><span>${i + 1}</span>${esc(s.name)}<small>${CATS[s.category]}</small></h4><div class="rgrid">${window.SP.fuzzy.rank(tools, s.category, gctx, 3).map((x, k) => card(x, k, g.id)).join("")}</div></div>`).join("");
    }).join("");
    box.hidden = false;
  };

  // Stage 7: feedback taps and the "what it has learned" panel
  function renderLearn() {
    const s = window.SP.neural.stats(), nm = id => (tools.find(t => t.id === id) || { name: id }).name, gn = id => (flows.find(f => f.id === id) || { name: id }).name;
    $("learn-body").innerHTML = `<div class="row sumrow"><span class="uc main">${s.n} tap${s.n === 1 ? "" : "s"}</span><span class="uc">Learning confidence: ${s.label}</span><span class="uc">Worked ${s.worked}</span><span class="uc">Didn't work ${s.failed}</span><span class="uc">Never moves a score more than ${s.max} points</span></div>
      <div class="meter"><i style="width:${Math.round(s.conf * 100)}%"></i></div>
      ${s.recent.length ? `<ul class="warns lrn">${s.recent.map(b => `<li>${esc(nm(b.tid))} for ${esc(gn(b.goal))}: ${b.y ? "worked" : "did not work"}</li>`).join("")}</ul>` : '<p class="note">No feedback yet. Tap "Worked" or "Didn\'t work" on a ranked tool above and the scores start to adapt.</p>'}
      <p class="note">It was pre-trained on ${s.pre.n.toLocaleString("en-IN")} made-up examples so it starts neutral (average error ${s.pre.err < .1 ? "under 0.1" : s.pre.err} points against the rules). It learns on this device only, so it is weak until you give it many taps. Clearing your browser data erases it, so download a backup.</p>`;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-fb]"); if (!b) return;
    const tool = tools.find(t => t.id === b.dataset.tid); if (!tool) return;
    window.SP.neural.feedback(tool, ctxBy[b.dataset.goal] || { goal: b.dataset.goal }, +b.dataset.base, b.dataset.fb === "1");
    document.dispatchEvent(new CustomEvent("sp:learned"));
  });
  document.addEventListener("sp:learned", renderLearn);
  $("ln-export").addEventListener("click", () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([window.SP.neural.exportJSON()], { type: "application/json" }));
    a.download = "stackpilot-learning.json"; a.click(); URL.revokeObjectURL(a.href);
  });
  $("ln-import").addEventListener("change", e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { $("ln-msg").textContent = window.SP.neural.importJSON(t) ? "Loaded your saved learning." : "That file does not match this version of the catalog."; document.dispatchEvent(new CustomEvent("sp:learned")); });
    e.target.value = "";
  });
  $("ln-reset").addEventListener("click", () => { window.SP.neural.reset(); $("ln-msg").textContent = "Learning reset."; document.dispatchEvent(new CustomEvent("sp:learned")); });
})();
