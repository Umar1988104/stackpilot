// Stage 4: draws the planned flow
window.SP = window.SP || {};
(function () {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function render(r, flow) {
    const n = r.choice.length;
    const nodes = r.choice.map((t, i) => {
      const f = r.fits[i], l = r.links[i];
      const arrow = i < n - 1 ? `<span class="arw ${l.checked ? (l.score === 1 ? "ok" : "warn") : "na"}" title="${esc(l.warn.join(". "))}">${l.checked ? (l.score === 1 ? esc(l.formats.join(" / ")) + " ✓" : "⚠ handoff") : ""}</span>` : "";
      return `<div class="cn" style="--i:${i}"><small>${i + 1}. ${esc(flow.steps[i].name)}</small><b>${esc(t.name)}</b>
        <span class="fit ${f.label.split(" ")[0].toLowerCase()}">${f.label} ${f.score}</span>
        ${window.SP.trust.badge(t)}<span class="alt">${r.alts[i].length ? "Also: " + r.alts[i].map(esc).join(", ") : ""}</span></div>${arrow}`;
    }).join("");
    const checked = r.links.filter(l => l.checked), okc = checked.filter(l => l.score === 1).length;
    const avg = Math.round(r.fits.reduce((s, f) => s + f.score, 0) / n), distinct = new Set(r.choice.map(t => t.id)).size;
    const warns = r.links.map((l, i) => l.warn.map(w => `<li>${esc(flow.steps[i].name)} to ${esc(flow.steps[i + 1].name)}: ${esc(w)}</li>`).join("")).join("");
    const ga = r.exact == null ? "" : ` Exhaustive search over all ${r.space.toLocaleString("en-IN")} combinations scored ${(r.exact * 100).toFixed(1)}. The genetic planner found ${(r.fitness * 100).toFixed(1)}, which is ${Math.round(r.fitness / r.exact * 100)}% of the best possible.`;
    const first = r.history[0].best, last = r.history[r.history.length - 1].best;
    return `<h3 class="gh">${esc(flow.name)}</h3>
      <div class="chain">${nodes}</div>
      <div class="row sumrow"><span class="uc main">Plan score ${Math.round(r.fitness * 100)}</span><span class="uc">Average fit ${avg}</span>
        <span class="uc">Handoffs ${checked.length ? okc + " of " + checked.length + " ok" : "none to check"}</span><span class="uc">${distinct} tool${distinct > 1 ? "s" : ""}</span>
        <span class="uc">Cost: ₹0 on free tiers</span></div>
      ${warns ? `<ul class="warns">${warns}</ul>` : ""}
      <p class="note">Free-tier limits are not verified yet, so real costs are not added up. The genetic planner ran ${r.params.gen} generations with ${r.params.pop} plans each${last - first > 1e-9 ? ", and its best score rose from " + (first * 100).toFixed(1) + " to " + (last * 100).toFixed(1) : ", and its first generation was already at its best score (" + (last * 100).toFixed(1) + ")"}.${ga}</p>`;
  }
  window.SP.flowchart = { ready: true, render };
})();
