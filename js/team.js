// Stage 6: team mode UI. Splits the planned tasks across people with the second genetic algorithm.
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LEVELS = ["beginner", "intermediate", "expert"];
  const CATS = { design: "Design", writing: "Writing", coding: "Coding", presentations: "Slides", "video-audio": "Video", research: "Research", "data-automation": "Data", hosting: "Hosting" };
  let people = [];

  function setPeople(n, levels) {
    n = Math.max(1, Math.min(8, n | 0));
    while (people.length > n) people.pop();
    while (people.length < n) people.push({ name: "Person " + (people.length + 1), level: "beginner", strengths: [] });
    if (levels) levels.slice(0, n).forEach((l, i) => people[i].level = l);
    $("team-n").value = n; rows();
  }
  function rows() {
    $("team-people").innerHTML = people.map((p, i) => `<div class="pp"><div class="pt"><input class="pn" data-i="${i}" value="${esc(p.name)}" aria-label="Name of person ${i + 1}">
      <select class="pl" data-i="${i}" aria-label="Skill level of ${esc(p.name)}">${LEVELS.map(l => `<option${p.level === l ? " selected" : ""}>${l}</option>`).join("")}</select></div>
      <div class="pc"><span class="lab">Good at</span>${Object.keys(CATS).map(c => `<button type="button" class="chip sm${p.strengths.includes(c) ? " on" : ""}" data-i="${i}" data-c="${c}">${CATS[c]}</button>`).join("")}</div></div>`).join("");
  }

  function run() {
    const plans = (window.SP.state && window.SP.state.plans) || [];
    if (!plans.length) { $("team-out").innerHTML = '<p class="note">Describe a goal in the search bar first. The team plan splits that plan into tasks.</p>'; return; }
    const tasks = [];
    plans.forEach(pl => pl.res.choice.forEach((tool, i) => tasks.push({ flow: pl.flow.name, step: pl.flow.steps[i].name, category: pl.flow.steps[i].category, tool })));
    const r = window.SP.genetic.assign(tasks, people); window.SP.state = window.SP.state || {}; window.SP.state.team = r; window.SP.state.teamTasks = tasks; window.SP.state.people = people.map(p => ({ name: p.name, level: p.level }));
    const lab = v => v >= .9 ? ["strong", "Good match"] : v >= .4 ? ["okay", "Stretch"] : ["poor", "Too hard"];
    const maxLoad = Math.max(...r.load, 1);
    const cards = people.map((p, j) => {
      const mine = tasks.map((t, i) => ({ t, i })).filter(x => r.assignment[x.i] === j);
      return `<article class="pr"><div class="pt2"><b>${esc(p.name)}</b><span class="uc">${p.level}</span></div>
        <div class="meter"><i style="width:${Math.round(r.load[j] / maxLoad * 100)}%"></i></div>
        <ul>${mine.length ? mine.map(x => { const l = lab(r.lvl[x.i]); return `<li><span>${esc(x.t.step)} with <b>${esc(x.t.tool.name)}</b><small>${esc(x.t.flow)}</small></span><span class="fit ${l[0]}">${l[1]}</span></li>`; }).join("") : '<li class="note">No tasks. The team is larger than the work.</li>'}</ul></article>`;
    }).join("");
    const stretch = tasks.map((t, i) => ({ t, i })).filter(x => r.lvl[x.i] < .9);
    const warn = stretch.length ? `<p class="warns">${stretch.length} task${stretch.length > 1 ? "s are" : " is"} above the assignee's level (${stretch.map(x => esc(people[r.assignment[x.i]].name) + ": " + esc(x.t.step)).join("; ")}). Pair them with someone more experienced, or pick an easier tool.</p>` : "";
    const ga = r.exact == null ? `There are ${r.space.toLocaleString("en-IN")} possible splits, too many to check one by one, which is where the genetic algorithm earns its place.`
      : `Checking all ${r.space.toLocaleString("en-IN")} splits scored ${(r.exact * 100).toFixed(1)}. The genetic algorithm found ${(r.fitness * 100).toFixed(1)}, which is ${Math.round(r.fitness / r.exact * 100)}% of the best possible.`;
    $("team-out").innerHTML = `<div class="row sumrow"><span class="uc main">Team score ${Math.round(r.fitness * 100)}</span><span class="uc">Skill match ${Math.round(r.match * 100)}%</span><span class="uc">Workload balance ${Math.round(r.balance * 100)}%</span><span class="uc">${tasks.length} tasks, ${people.length} ${people.length > 1 ? "people" : "person"}</span></div>
      <div class="pgrid">${cards}</div>${warn}
      <p class="note">The tools come from your plan above. Workload counts harder tools as more effort. ${ga}</p>`;
  }

  $("team-n").addEventListener("change", e => { setPeople(+e.target.value || 1); run(); });
  $("team-run").addEventListener("click", run);
  $("team-people").addEventListener("input", e => { const i = e.target.dataset.i; if (e.target.classList.contains("pn")) people[i].name = e.target.value || "Person " + (+i + 1); });
  $("team-people").addEventListener("change", e => { if (e.target.classList.contains("pl")) { people[e.target.dataset.i].level = e.target.value; run(); } });
  $("team-people").addEventListener("click", e => {
    const b = e.target.closest("[data-c]"); if (!b) return;
    const s = people[b.dataset.i].strengths, k = s.indexOf(b.dataset.c); k < 0 ? s.push(b.dataset.c) : s.splice(k, 1);
    rows(); run();
  });
  window.SP.team = {
    ready: true,
    onPlan(r, fresh) {
      if (!r) { $("team-out").innerHTML = ""; return; }
      if (fresh && (r.mix || r.team)) setPeople(r.team || r.mix.length, r.mix || Array(r.team).fill(r.skill || "beginner"));
      run();
    }
  };
  setPeople(3);
})();
