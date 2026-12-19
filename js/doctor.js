// Stage 5: trust badges and evidence, Stack Doctor, compatibility checker
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const QUAL = { official: "official page", press: "press report" };
  const CATS = { design: "Design", writing: "Writing", coding: "Coding", presentations: "Slides", "video-audio": "Video and audio", research: "Research", "data-automation": "Data and automation", hosting: "Hosting" };

  const trust = {
    cls: s => s >= 80 ? "high" : s >= 60 ? "mid" : "low",
    badge: t => t.trustScore == null ? `<span class="tb none">${t.status === "partial" ? "Trust: partly checked" : "Trust: not verified"}</span>` : `<span class="tb ${trust.cls(t.trustScore)}">Trust ${t.trustScore}</span>`,
    evidence: t => {
      if (!t.claims || !t.claims.length) return "";
      const b = t.trustBreakdown;
      return `<details class="ev"><summary>Evidence and sources</summary>${b ? `<p class="note">Training ${b.training}/25, where data goes ${b.location}/25, retention ${b.retention}/25, evidence ${b.evidence}/25</p>` : ""}
        <ul>${t.claims.map(c => `<li>${esc(c.text)} <a href="${esc(c.source)}" target="_blank" rel="noopener noreferrer">${QUAL[c.quality] || "source"}</a> <small>checked ${esc(c.date)}</small></li>`).join("")}</ul>
        ${t.notFound ? `<p class="note">Not found: ${esc(t.notFound)}</p>` : ""}</details>`;
    }
  };
  window.SP.trust = trust;

  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const FREE = ["open-source", "free"];

  function doctor(tools, text) {
    const used = [], unknown = [];
    text.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean).forEach(tok => {
      const n = norm(tok); if (!n) return;
      const t = tools.find(x => norm(x.name) === n || x.id === n) || (n.length >= 5 && tools.find(x => norm(x.name).includes(n))) || tools.find(x => norm(x.name).length >= 5 && n.includes(norm(x.name)));
      if (t) { if (!used.includes(t)) used.push(t); } else unknown.push(tok);
    });
    if (!used.length) return `<p class="note">I did not recognise any of those tools. The catalog has ${tools.length} tools, so try names like Canva, Notion or GitHub.${unknown.length ? "" : ""}</p>`;
    const by = {}; used.forEach(t => (by[t.category] = by[t.category] || []).push(t));
    const overlap = Object.keys(by).filter(c => by[c].length > 1).map(c => `<li>You have ${by[c].length} ${CATS[c].toLowerCase()} tools: ${by[c].map(t => esc(t.name)).join(" and ")}. Check whether you need all of them.</li>`);
    const alts = used.filter(t => !FREE.includes(t.model)).map(t => {
      const a = tools.filter(x => x.category === t.category && FREE.includes(x.model) && !used.includes(x)).slice(0, 3).map(x => esc(x.name));
      return a.length ? `<li>Instead of ${esc(t.name)}, free or open-source options in ${CATS[t.category].toLowerCase()}: ${a.join(", ")}. Check that they fit your needs.</li>` : "";
    }).filter(Boolean);
    const gaps = Object.keys(CATS).filter(c => !by[c]).map(c => CATS[c]);
    const safety = used.map(t => `<li>${esc(t.name)} ${trust.badge(t)}</li>`);
    const unver = used.filter(t => t.trustScore == null).map(t => esc(t.name));
    const low = used.filter(t => t.trustScore != null && t.trustScore < 60).map(t => esc(t.name));
    const sec = (h, items, empty) => `<div class="dsec"><h4>${h}</h4>${items.length ? `<ul>${items.join("")}</ul>` : `<p class="note">${empty}</p>`}</div>`;
    return `<p class="note">Recognised ${used.length} tool${used.length > 1 ? "s" : ""}: ${used.map(t => esc(t.name)).join(", ")}.${unknown.length ? " Not in the catalog yet: " + unknown.map(esc).join(", ") + "." : ""}</p>
      <div class="dgrid">${sec("Possible overlap", overlap, "No two tools do the same kind of job.")}
      ${sec("Free options to consider", alts, "Nothing to suggest. You already use free or open-source tools here.")}
      ${sec("Gaps in your workflow", gaps.length ? [`<li>No tool yet for: ${gaps.join(", ")}. This only matters if your work needs it.</li>`] : [], "Every category is covered.")}
      ${sec("Data safety", safety, "")}</div>
      ${unver.length ? `<p class="warns">Trust is not verified for ${unver.join(", ")}. Avoid private data in them until it is checked.</p>` : ""}
      ${low.length ? `<p class="warns">Low trust score: ${low.join(", ")}. Review their privacy settings.</p>` : ""}
      <p class="note">Prices are not verified yet, so this cannot find wasted subscriptions, only duplicates and free options.</p>`;
  }

  function compat(tools) {
    const sorted = tools.slice().sort((a, b) => a.name.localeCompare(b.name));
    const opts = sorted.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join("");
    $("cc-a").innerHTML = opts; $("cc-b").innerHTML = opts; $("cc-b").value = "gamma"; $("cc-a").value = "gdocs";
    const run = () => {
      const A = tools.find(t => t.id === $("cc-a").value), B = tools.find(t => t.id === $("cc-b").value);
      const sh = A.exports.filter(f => B.imports.includes(f)), ch = l => l.length ? l.map(f => `<span class="uc">${f}</span>`).join("") : '<span class="note">none listed</span>';
      const v = sh.length ? `Good handoff: ${esc(A.name)} can export ${sh.join(", ")} and ${esc(B.name)} can import it.`
        : !A.exports.length ? `${esc(A.name)} lists no export formats, so files cannot be handed over directly. Copy-paste of text still works.`
        : !B.imports.length ? `${esc(B.name)} lists no import formats. Copy-paste of text still works.`
        : `No shared format. Copy-paste of text still works, but files need converting.`;
      $("cc-out").innerHTML = `<div class="${sh.length ? "okmsg" : "warns"}">${v}</div>
        <div class="row"><span class="lab">${esc(A.name)} exports</span>${ch(A.exports)}</div><div class="row"><span class="lab">${esc(B.name)} imports</span>${ch(B.imports)}</div>
        <p class="note">Format lists are draft data and not yet verified.</p>`;
    };
    $("cc-a").addEventListener("change", run); $("cc-b").addEventListener("change", run); run();
  }

  if (window.SP.ui && window.SP.ui.data) window.SP.ui.data().then(({ tools }) => {
    compat(tools);
    $("doc-run").addEventListener("click", () => { $("doc-out").innerHTML = doctor(tools, $("doc-in").value); });
    $("doc-ex").addEventListener("click", () => { $("doc-in").value = "Canva, Figma, Notion, Google Docs, GitHub"; $("doc-out").innerHTML = doctor(tools, $("doc-in").value); });
  });
})();
