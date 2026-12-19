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
      ${window.SP.trust.evidence(t)}
      <footer><span class="dr">${t.status === "verified" ? "Verified " + esc(t.lastVerified) : t.status === "partial" ? "Partly checked " + esc(t.lastVerified) : "Draft, not verified yet"}</span><a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Visit site</a></footer></article>`).join("")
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
  const loadP = Promise.all([fetch("data/tools.json").then(r => r.json()), fetch("data/flows.json").then(r => r.json())]).then(([a, b]) => {
    tools = a.tools; flows = b.flows; bind(); chips(); render();
  }).catch(() => { $("lib-count").textContent = "Could not load the catalog. Check that data/tools.json is uploaded."; });

  // Stage 3: ranked tools for each step of the detected goal(s)
  const card = (x, k) => `<article class="rc"><div class="rh"><span class="rank">${k + 1}</span><h5>${esc(x.tool.name)}</h5><span class="fit ${x.label.split(" ")[0].toLowerCase()}">${x.label} ${x.score}</span></div>
    <div class="meter"><i style="width:${x.score}%"></i></div>${window.SP.trust.badge(x.tool)}
    <ul class="why">${x.pros.slice(0, 2).map(p => `<li class="p">${esc(p)}</li>`).join("")}${x.cons.slice(0, 2).map(p => `<li class="c">${esc(p)}</li>`).join("")}${x.pros.length + x.cons.length ? "" : '<li class="n">No strong signals, so ranked by the basics</li>'}</ul>
    <details><summary>Rules that fired</summary><ol>${x.fired.map(f => `<li>${esc(f.text)} <small>strength ${f.w}</small></li>`).join("") || "<li>None. Only the default rule applied.</li>"}</ol></details>
    <a href="${esc(x.tool.url)}" target="_blank" rel="noopener noreferrer">Visit site</a></article>`;
  window.SP.ui.data = () => loadP.then(() => ({ tools, flows }));
  window.SP.ui.showRecs = async r => {
    await loadP; const box = $("recs");
    if (!r.goals.length) { box.hidden = true; return; }
    const ctx = { budget: r.budget, skill: r.skill, urgency: r.urgency, privacy: r.privacy, offline: r.offline, platform: r.platform, platName: r.platformName };
    $("recs-body").innerHTML = r.goals.map(g => {
      const f = flows.find(x => x.id === g.id);
      return `<h3 class="gh">${esc(f.name)}</h3>` + f.steps.map((s, i) =>
        `<div class="rstep"><h4><span>${i + 1}</span>${esc(s.name)}<small>${CATS[s.category]}</small></h4><div class="rgrid">${window.SP.fuzzy.rank(tools, s.category, ctx, 3).map(card).join("")}</div></div>`).join("");
    }).join("");
    box.hidden = false;
  };
})();
