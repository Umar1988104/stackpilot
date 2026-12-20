// Stage 9: compare mode, what-if, export, saved stacks with share links, beginner mode
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CATS = { design: "Design", writing: "Writing", coding: "Coding", presentations: "Slides", "video-audio": "Video and audio", research: "Research", "data-automation": "Data and automation", hosting: "Hosting" };
  const PLAT = { web: "Web", win: "Windows", mac: "macOS", lin: "Linux", and: "Android", ios: "iOS" };
  const MODEL = { "open-source": "Open source", free: "Free", freemium: "Free tier", paid: "Paid" };
  const COLLAB = { realtime: "Real-time co-editing", async: "Share and review", solo: "Solo use" };
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } };
  const store = (k, v) => { try { v === undefined ? 0 : localStorage.setItem(k, v); return localStorage.getItem(k); } catch (e) { return null; } };
  let beginner = store("stackpilot.beginner.v1") === "1", tools = [], flows = [];

  // ---------- Beginner mode: plain words and a short "how to start" for each tool ----------
  function howto(t) {
    if (!beginner) return "";
    const desk = t.platforms.some(p => ["win", "mac", "lin"].includes(p)), web = t.platforms.includes("web"), h = host(t.url);
    const s1 = web && desk ? `Open it in your browser at <b>${esc(h)}</b>, or download the app from there.` : web ? `Open <b>${esc(h)}</b> in your browser.` : `Download it from its official site, <b>${esc(h)}</b>.`;
    const s2 = ["open-source", "free"].includes(t.model) ? "It is free to use, so you do not need to pay." : t.model === "freemium" ? "Make a free account. The free plan has limits that are not verified here yet, so check its pricing page before you depend on it." : "It needs payment, so check its pricing page first.";
    const s3 = `Try one small job first: ${esc(t.tasks[0])}.`;
    const s4 = t.trustScore == null ? "Its privacy rules are not verified here yet. Keep private data out of it until you have read its privacy page." : `Its privacy rules were checked on ${esc(t.lastVerified)}. Open "Evidence and sources" to read why.`;
    return `<details class="how" open><summary>How to start</summary><p class="note">${esc(t.description)}</p><ol><li>${s1}</li><li>${s2}</li><li>${s3}</li><li>${s4}</li></ol><p class="note">Made from the catalog, not a full tutorial.</p></details>`;
  }
  window.SP.extras = { howto, isBeginner: () => beginner };
  function setBeginner(on, save) {
    beginner = on; document.body.classList.toggle("beginner", on); $("bm").checked = on; $("glossary").hidden = !on;
    if (save) store("stackpilot.beginner.v1", on ? "1" : "0");
    document.dispatchEvent(new CustomEvent("sp:beginner"));
  }

  // ---------- helpers on the current plan ----------
  const st = () => window.SP.state || {};
  const havePlan = () => st().plans && st().plans.length;
  const effBudget = () => st().budget;

  // ---------- Compare mode ----------
  let cmp = [];
  function cmpRender() {
    const sel = cmp.map(id => tools.find(t => t.id === id)).filter(Boolean);
    const p0 = havePlan() ? st().plans[0] : null, sec = window.SP.trust.sec;
    const rows = [["Category", t => CATS[t.category]], ["Pricing type", t => MODEL[t.model]], ["Skill level", t => t.skill], ["Platforms", t => t.platforms.map(p => PLAT[p]).join(", ")],
      ["Trust score", t => t.trustScore == null ? "Not verified" : t.trustScore, t => t.trustScore],
      ["Security type", t => sec(t)[0]], ["Collaboration (draft)", t => COLLAB[t.collab] || "Unknown"], ["Open source", t => t.model === "open-source" ? "Yes" : "No"],
      ["Can export", t => t.exports.join(", ") || "none listed"], ["Can import", t => t.imports.join(", ") || "none listed"],
      ["Fit for your goal", t => p0 ? window.SP.fuzzy.score(t, p0.ctx).score : "Plan a goal first", t => p0 ? window.SP.fuzzy.score(t, p0.ctx).score : null]];
    $("cm-out").innerHTML = `<table class="cmp"><thead><tr><th></th>${sel.map(t => `<th>${esc(t.name)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => {
      const nums = r[2] ? sel.map(t => r[2](t)) : [], best = nums.length ? Math.max(...nums.filter(n => n != null)) : null;
      return `<tr><th>${r[0]}</th>${sel.map((t, i) => `<td${r[2] && nums[i] != null && nums[i] === best && sel.length > 1 ? ' class="best"' : ""}>${esc(r[1](t))}</td>`).join("")}</tr>`;
    }).join("")}</tbody></table><p class="note">Format lists and collaboration types are draft data. The best number in a row is highlighted.</p>`;
  }
  function cmpInit() {
    const opts = tools.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join("");
    ["a", "b", "c"].forEach(k => $("cm-" + k).innerHTML = (k === "c" ? '<option value="">No third tool</option>' : "") + opts);
    cmp = ["canva", "figma"]; sync();
    ["a", "b", "c"].forEach((k, i) => $("cm-" + k).addEventListener("change", e => { cmp[i] = e.target.value; cmp = cmp.filter(Boolean); sync(); }));
    function sync() { ["a", "b", "c"].forEach((k, i) => $("cm-" + k).value = cmp[i] || ""); cmpRender(); }
    cmpInit.sync = sync;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-cmp]"); if (!b || !tools.length) return;
    const id = b.dataset.cmp; if (!cmp.includes(id)) { cmp.push(id); if (cmp.length > 3) cmp.shift(); }
    cmpInit.sync(); window.SP.go("stack"); setTimeout(() => $("cmp").scrollIntoView({ behavior: "smooth" }), 80);
  });

  // ---------- What if ----------
  function wiFill() {
    const s = st(); $("whatif").hidden = !havePlan(); if (!havePlan()) return;
    const seen = new Map(); s.plans.forEach(p => p.res.choice.forEach(t => seen.set(t.id, t)));
    const keep = $("wi-tool").value; $("wi-tool").innerHTML = [...seen.values()].map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join(""); if (seen.has(keep)) $("wi-tool").value = keep;
  }
  function wiRun() {
    const id = $("wi-tool").value, gone = $("wi-kind").value === "gone", name = (tools.find(t => t.id === id) || {}).name;
    const t2 = gone ? tools.filter(t => t.id !== id) : tools.map(t => t.id === id ? Object.assign({}, t, { model: "paid" }) : t);
    const out = st().plans.map(p => {
      const nr = window.SP.genetic.plan(p.flow, t2, p.ctx), ch = p.res.choice.map((t, i) => ({ step: p.flow.steps[i].name, a: t.name, b: nr.choice[i].name })).filter(r => r.a !== r.b);
      return `<h3 class="gh">${esc(p.flow.name)}</h3>` + (ch.length ? `<ul class="wi">${ch.map(r => `<li><b>${esc(r.step)}</b>: ${esc(r.a)} <span class="arr">→</span> <b>${esc(r.b)}</b></li>`).join("")}</ul><p class="note">Plan score ${Math.round(p.res.fitness * 100)} <span class="arr">→</span> ${Math.round(nr.fitness * 100)}. ${nr.links.filter(l => l.checked && l.score < 1).length ? "Some handoffs now need a closer look." : "Handoffs still work."}</p>` : `<p class="note">No change. This plan does not depend on ${esc(name)} in a way that matters.</p>`);
    }).join("");
    $("wi-out").innerHTML = out + (!gone && effBudget() == null ? '<p class="note">You have not set a budget, so a price change barely moves the ranking. Set one with the budget slider and try again.</p>' : "");
  }

  // ---------- Export ----------
  const when = () => new Date().toISOString().slice(0, 10);
  function limits() { const P = st().parse || {}, c = []; if (effBudget() != null) c.push("budget ₹" + effBudget() + " a month"); if (P.skill) c.push(P.skill + " skill"); if (P.team) c.push("team of " + P.team); if (P.urgency) c.push("urgent"); if (P.privacy) c.push("private data"); if (P.offline) c.push("offline"); return c; }
  function teamLines() {
    const s = st(); if (!s.team || !s.teamTasks) return [];
    return s.people.map((p, j) => ({ p, tasks: s.teamTasks.filter((t, i) => s.team.assignment[i] === j) })).map(x => ({ name: x.p.name, level: x.p.level, items: x.tasks.map(t => `${t.step} with ${t.tool.name} (${t.flow})`) }));
  }
  function md() {
    const s = st(), P = s.parse || {}, L = ["# StackPilot plan", "", `**Goal:** ${P.text || ""}`]; const c = limits();
    if (c.length) L.push(`**Limits:** ${c.join(", ")}`); L.push(`**Made on:** ${when()}`, "");
    s.plans.forEach(p => {
      L.push(`## ${p.flow.name}`, "");
      p.res.choice.forEach((t, i) => {
        const f = p.res.fits[i], l = p.res.links[i];
        L.push(`- [ ] **${p.flow.steps[i].name}:** ${t.name} (${f.label.toLowerCase()} ${f.score}, ${t.trustScore == null ? "trust not verified" : "trust " + t.trustScore}) ${t.url}`);
        if (l && l.checked) L.push(`  - Handoff to the next step: ${l.score === 1 ? l.formats.join(" or ") + " works" : "warning, " + l.warn.join("; ")}`);
      }); L.push("");
    });
    const tl = teamLines(); if (tl.length) { L.push("## Team split", ""); tl.forEach(x => { L.push(`**${x.name}** (${x.level})`); x.items.forEach(i => L.push(`- [ ] ${i}`)); L.push(""); }); }
    L.push("## Notes", "- Tool data is a draft. Prices are not verified, so real costs are not added up.", "- Trust scores come from public policy on the date checked. They are guidance, not a guarantee.");
    return L.join("\n");
  }
  function download(name, blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  function png() {
    const s = st(), W = 1200, PAD = 40, plans = s.plans, rowH = 190, H = 150 + plans.length * (rowH + 60) + 70;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
    const F = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    const rr = (x, y, w, h, r, fill, stroke) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); } };
    const wrap = (txt, x, y, mw, lh, max) => { const w = txt.split(" "); let line = "", n = 0; for (const word of w) { const t = line ? line + " " + word : word; if (g.measureText(t).width > mw && line) { g.fillText(line, x, y + n * lh); line = word; if (++n >= max) return; } else line = t; } g.fillText(line, x, y + n * lh); };
    g.fillStyle = "#f6f4ff"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#6a3df0"; g.font = `800 34px ${F}`; g.fillText("StackPilot plan", PAD, 64);
    g.fillStyle = "#0e0b1f"; g.font = `600 20px ${F}`; wrap(`Goal: ${(s.parse || {}).text || ""}`, PAD, 100, W - 2 * PAD, 26, 2);
    g.fillStyle = "#5d5a73"; g.font = `16px ${F}`; g.fillText((limits().join(", ") || "No limits given") + "   |   " + when(), PAD, 138);
    plans.forEach((p, k) => {
      const y0 = 170 + k * (rowH + 60), n = p.res.choice.length, gap = 34, bw = (W - 2 * PAD - (n - 1) * gap) / n;
      g.fillStyle = "#6a3df0"; g.font = `700 22px ${F}`; g.fillText(p.flow.name, PAD, y0);
      p.res.choice.forEach((t, i) => {
        const x = PAD + i * (bw + gap), y = y0 + 16, f = p.res.fits[i];
        rr(x, y, bw, rowH, 18, "#ffffff", "#cdbdff");
        g.fillStyle = "#5d5a73"; g.font = `14px ${F}`; g.fillText(`${i + 1}. ${p.flow.steps[i].name}`, x + 14, y + 28);
        g.fillStyle = "#0e0b1f"; g.font = `700 19px ${F}`; wrap(t.name, x + 14, y + 60, bw - 28, 23, 2);
        g.font = `600 14px ${F}`; g.fillStyle = f.score >= 70 ? "#17724b" : f.score >= 45 ? "#8a5a00" : "#a32020"; g.fillText(`${f.label} ${f.score}`, x + 14, y + 122);
        g.fillStyle = "#5d5a73"; g.font = `13px ${F}`; g.fillText(t.trustScore == null ? "Trust not verified" : `Trust ${t.trustScore}`, x + 14, y + 146);
        g.fillText(MODEL[t.model] || "", x + 14, y + 168);
        if (i < n - 1) { const l = p.res.links[i], ax = x + bw + 4; g.strokeStyle = l.checked && l.score < 1 ? "#e0a100" : "#6a3df0"; g.lineWidth = 3; g.beginPath(); g.moveTo(ax, y + rowH / 2); g.lineTo(ax + gap - 10, y + rowH / 2); g.stroke(); g.beginPath(); g.moveTo(ax + gap - 10, y + rowH / 2 - 6); g.lineTo(ax + gap - 2, y + rowH / 2); g.lineTo(ax + gap - 10, y + rowH / 2 + 6); g.fillStyle = g.strokeStyle; g.fill(); }
      });
    });
    g.fillStyle = "#5d5a73"; g.font = `14px ${F}`; g.fillText("Tool data is a draft. Trust scores are based on public policy on the date checked, not a guarantee. Made with StackPilot.", PAD, H - 28);
    cv.toBlob(b => download("stackpilot-plan.png", b), "image/png");
  }
  function printSheet() {
    const s = st(), P = s.parse || {}, tl = teamLines();
    $("print-sheet").innerHTML = `<h1>StackPilot plan</h1><p><b>Goal:</b> ${esc(P.text || "")}</p><p>${esc(limits().join(", "))} (${when()})</p>` + s.plans.map(p => `<h2>${esc(p.flow.name)}</h2><ol>${p.res.choice.map((t, i) => { const f = p.res.fits[i], l = p.res.links[i]; return `<li><b>${esc(p.flow.steps[i].name)}:</b> ${esc(t.name)} (${f.label.toLowerCase()} ${f.score}, ${t.trustScore == null ? "trust not verified" : "trust " + t.trustScore}) <i>${esc(t.url)}</i>${l && l.checked ? `<br><small>Handoff: ${l.score === 1 ? esc(l.formats.join(" or ")) + " works" : "warning, " + esc(l.warn.join("; "))}</small>` : ""}</li>`; }).join("")}</ol>`).join("")
      + (tl.length ? "<h2>Team split</h2>" + tl.map(x => `<p><b>${esc(x.name)}</b> (${x.level})</p><ul>${x.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`).join("") : "")
      + "<p><small>Tool data is a draft. Prices are not verified. Trust scores are based on public policy on the date checked, not a guarantee.</small></p>";
    window.print();
  }

  // ---------- Saved stacks and share links ----------
  const b64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64 = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))));
  const link = o => location.origin + location.pathname + "#/plan/" + b64({ t: o.t, b: o.b, n: o.n });
  const list = () => { try { return JSON.parse(store("stackpilot.stacks.v1") || "[]"); } catch (e) { return []; } };
  function svRender() {
    const l = list(); $("sv-list").innerHTML = l.length ? l.map(o => `<div class="svi"><div><b>${esc(o.n)}</b><small>${esc(o.t)}${o.b != null ? " | ₹" + o.b : ""} | saved ${esc(o.d)}</small></div><div class="svb"><button type="button" class="chip sm" data-sv="load" data-id="${o.id}">Open</button><button type="button" class="chip sm" data-sv="link" data-id="${o.id}">Copy link</button><button type="button" class="chip sm" data-sv="del" data-id="${o.id}">Delete</button></div></div>`).join("") : '<p class="note">Nothing saved yet. Make a plan, name it, and save it.</p>';
  }
  function svInit() {
    $("sv-save").addEventListener("click", () => {
      const s = st(); if (!s.parse || !havePlan()) { $("sv-msg").textContent = "Make a plan first, then save it."; return; }
      const l = list(), n = $("sv-name").value.trim() || s.parse.text.slice(0, 28);
      l.unshift({ id: Date.now().toString(36), n, t: s.parse.text, b: effBudget() == null ? null : effBudget(), d: when() }); store("stackpilot.stacks.v1", JSON.stringify(l.slice(0, 30)));
      $("sv-name").value = ""; $("sv-msg").textContent = `Saved "${n}".`; if (window.SP.toast) window.SP.toast(`Saved "${n}"`); svRender();
    });
    $("sv-list").addEventListener("click", e => {
      const b = e.target.closest("[data-sv]"); if (!b) return; const l = list(), o = l.find(x => x.id === b.dataset.id); if (!o) return;
      if (b.dataset.sv === "load") window.SP.run(o.t, o.b);
      else if (b.dataset.sv === "del") { store("stackpilot.stacks.v1", JSON.stringify(l.filter(x => x.id !== o.id))); svRender(); }
      else { const u = link(o); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => { $("sv-msg").textContent = "Link copied. Anyone who opens it gets this plan rebuilt."; if (window.SP.toast) window.SP.toast("Link copied"); }, () => $("sv-msg").textContent = u); }
    });
    svRender();
  }

  // ---------- wire up ----------
  function msg(t) { $("ex-msg").textContent = t; if (window.SP.toast) window.SP.toast(t); }
  function exInit() {
    $("ex-md").addEventListener("click", () => { download("stackpilot-plan.md", new Blob([md()], { type: "text/markdown" })); msg("Downloaded the Markdown checklist."); });
    $("ex-copy").addEventListener("click", () => (navigator.clipboard ? navigator.clipboard.writeText(md()) : Promise.reject()).then(() => msg("Checklist copied."), () => msg("Copy is blocked here. Use the Markdown download instead.")));
    $("ex-png").addEventListener("click", () => { png(); msg("Downloaded the image."); });
    $("ex-pdf").addEventListener("click", () => { printSheet(); msg('In the print window, choose "Save as PDF" as the destination.'); });
  }
  const refresh = () => { $("export").hidden = !havePlan(); wiFill(); if ($("cm-out").innerHTML) cmpRender(); };
  window.SP.ui.data().then(d => {
    tools = d.tools; flows = d.flows; cmpInit(); exInit(); svInit();
    $("wi-run").addEventListener("click", wiRun);
    $("bm").addEventListener("change", e => setBeginner(e.target.checked, true));
    setBeginner(beginner, false); refresh();
  });
  ["sp:planned", "sp:learned"].forEach(ev => document.addEventListener(ev, () => { refresh(); $("wi-out").innerHTML = ""; }));
  // Opening a shared link: #/plan/<payload>
  window.addEventListener("load", () => {
    const seg = location.hash.replace(/^#\/?/, "").split("/");
    if (seg[0] === "plan" && seg[1]) { try { const o = unb64(seg[1]); if (o && o.t && window.SP.run) window.SP.run(String(o.t).slice(0, 300), typeof o.b === "number" ? o.b : null, true); } catch (e) {} }
  });
})();
