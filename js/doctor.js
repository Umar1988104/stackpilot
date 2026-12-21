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


  // Trust page: sourced scores, security type, collaboration, a checklist, and your own star ratings (kept on this device)
  function trustPage(tools) {
    const st = { q: "", ver: true, os: false, rt: false, sort: "trust" }; let R = {};
    try { R = JSON.parse(localStorage.getItem("stackpilot.ratings.v1") || "{}"); } catch (e) {}
    const saveR = () => { try { localStorage.setItem("stackpilot.ratings.v1", JSON.stringify(R)); } catch (e) {} };
    const COLLAB = { realtime: "Real-time co-editing", async: "Share and review", solo: "Solo use" };
    const sec = t => { const w = (t.dataSafety && t.dataSafety.whereDataGoes) || ""; return /device/.test(w) ? ["Local-first", "high"] : /public/.test(w) ? ["Public by design", "low"] : /provider/.test(w) ? ["Cloud, provider-stored", "mid"] : ["Security not verified", "none"]; };
    window.SP.trust.sec = sec;
    const chk = t => {
      const d = t.dataSafety || {}, tr = d.trainsOnUserData || "", cl = t.claims || [], off = cl.some(c => c.quality === "official");
      return [["No training on your content by default", /^no/.test(tr) ? "yes" : /setting/.test(tr) ? "part" : "unk"],
        ["Data stays on your device", /device/.test(d.whereDataGoes || "") ? "yes" : d.whereDataGoes ? "no" : "unk"],
        ["You can delete your data", /delete|no server copy/i.test(d.retention || "") ? "yes" : "unk"],
        ["Backed by official sources", off ? "yes" : cl.length ? "part" : "unk"],
        ["Open source", t.model === "open-source" ? "yes" : "no"],
        ["Real-time collaboration", t.collab === "realtime" ? "yes" : t.collab ? "no" : "unk"]];
    };
    const G = { yes: "✓", no: "✗", part: "~", unk: "?" };
    const chips = () => { $("tr-chips").innerHTML = [["ver", "Sourced trust data only"], ["os", "Open source"], ["rt", "Real-time collaboration"]].map(c => `<button type="button" class="chip${st[c[0]] ? " on" : ""}" data-f="${c[0]}">${c[1]}</button>`).join(""); };
    function render() {
      const q = st.q.toLowerCase();
      let l = tools.filter(t => (!q || (t.name + " " + t.description + " " + t.category).toLowerCase().includes(q)) && (!st.ver || (t.status === "verified" || t.status === "partial")) && (!st.os || t.model === "open-source") && (!st.rt || t.collab === "realtime"));
      l.sort((a, b) => st.sort === "name" ? a.name.localeCompare(b.name) : st.sort === "mine" ? (R[b.id] || 0) - (R[a.id] || 0) || a.name.localeCompare(b.name) : (b.trustScore ?? -1) - (a.trustScore ?? -1) || a.name.localeCompare(b.name));
      const scored = tools.filter(t => t.trustScore != null).length, src = tools.filter(t => (t.status === "verified" || t.status === "partial")).length;
      $("tr-count").textContent = `Showing ${l.length} of ${tools.length}. ${scored} have a trust score and ${src} have sourced data. The rest are not verified yet, so they are hidden until you turn off "Sourced trust data only".`;
      $("tr-grid").innerHTML = l.map(t => { const s = sec(t), k = trust.cls(t.trustScore ?? 0), r = R[t.id] || 0; return `<article class="tc"><div class="th"><span class="av">${esc(t.name[0])}</span><div><h3>${esc(t.name)}</h3><small>${CATS[t.category]}</small></div>
        <span class="gauge ${t.trustScore == null ? "none" : k}" style="--p:${t.trustScore ?? 0}" data-n="${t.trustScore ?? "?"}" title="${t.trustScore == null ? "Not scored yet" : "Trust score"}"></span></div>
        <div class="meta"><span class="tb ${s[1]}">${s[0]}</span><span class="tb none">${COLLAB[t.collab] || "Collaboration unknown"}</span>${t.model === "open-source" ? '<span class="tb high">Open source</span>' : ""}</div>
        <ul class="chk">${chk(t).map(c => `<li class="${c[1]}"><b>${G[c[1]]}</b>${c[0]}</li>`).join("")}</ul>
        <div class="stars" data-id="${t.id}" role="group" aria-label="Your rating for ${esc(t.name)}">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star${r >= n ? " on" : ""}" data-n="${n}" aria-label="Rate ${esc(t.name)} ${n} out of 5">★</button>`).join("")}<small>${r ? "Your rating: " + r + "/5" : "Rate it"}</small></div>
        ${trust.evidence(t)}</article>`; }).join("") || '<p class="note">No tools match. Try clearing a filter.</p>';
    }
    $("tr-q").addEventListener("input", e => { st.q = e.target.value.trim(); render(); });
    $("tr-sort").addEventListener("change", e => { st.sort = e.target.value; render(); });
    $("tr-chips").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (!b) return; st[b.dataset.f] = !st[b.dataset.f]; chips(); render(); });
    $("tr-grid").addEventListener("click", e => {
      const b = e.target.closest(".star"); if (!b) return; const id = b.parentNode.dataset.id, n = +b.dataset.n;
      R[id] === n ? delete R[id] : R[id] = n; saveR(); render();
    });
    chips(); render();
  }

  if (window.SP.ui && window.SP.ui.data) window.SP.ui.data().then(({ tools }) => {
    compat(tools); trustPage(tools);
    $("doc-run").addEventListener("click", () => { $("doc-out").innerHTML = doctor(tools, $("doc-in").value); });
    $("doc-ex").addEventListener("click", () => { $("doc-in").value = "Canva, Figma, Notion, Google Docs, GitHub"; $("doc-out").innerHTML = doctor(tools, $("doc-in").value); });
  });
})();
