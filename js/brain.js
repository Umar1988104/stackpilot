// Stage 8: Brain View. Shows the real internal state of the fuzzy engine, the genetic planner and the neural network.
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const EASE = { beginner: .9, intermediate: .55, expert: .25 };
  let sel = 0, timer = null, mark = null;

  function items() {
    const st = window.SP.state, out = [];
    if (st && st.plans) st.plans.forEach((pl, pi) => pl.res.choice.forEach((tool, i) => out.push({ pi, i, tool, pl, step: pl.flow.steps[i].name, ctx: pl.ctx || { goal: pl.flow.id } })));
    return out;
  }

  // Line chart of membership functions, with the current value marked
  function sets(defs, max, val, fmt) {
    const W = 360, H = 150, px = 26, x = v => px + v / max * (W - 2 * px), y = v => H - 26 - v * (H - 50);
    const lines = defs.map(d => { const pts = []; for (let k = 0; k <= 60; k++) { const v = max * k / 60; pts.push((k ? "L" : "M") + x(v).toFixed(1) + " " + y(d[1](v)).toFixed(1)); } return `<path d="${pts.join(" ")}" fill="none" stroke="${d[2]}" stroke-width="2.6" stroke-linecap="round"/>`; }).join("");
    const m = val == null ? "" : `<line x1="${x(val)}" x2="${x(val)}" y1="18" y2="${H - 26}" stroke="#0e0b1f" stroke-width="1.5" stroke-dasharray="4 4"/>` + defs.map(d => d[1](val) > .01 ? `<circle cx="${x(val)}" cy="${y(d[1](val))}" r="5" fill="${d[2]}" stroke="#fff" stroke-width="2"/>` : "").join("");
    const leg = defs.map((d, k) => `<text x="${px + k * 84}" y="12" font-size="11" fill="${d[2]}" font-weight="700">${d[0]}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="bvsvg" role="img">${leg}<line x1="${px}" x2="${W - px}" y1="${H - 26}" y2="${H - 26}" stroke="#e6e1fa"/>${lines}${m}<text x="${px}" y="${H - 8}" font-size="10" fill="#5d5a73">${fmt(0)}</text><text x="${W / 2}" y="${H - 8}" font-size="10" fill="#5d5a73" text-anchor="middle">${fmt(max / 2)}</text><text x="${W - px}" y="${H - 8}" font-size="10" fill="#5d5a73" text-anchor="end">${fmt(max)}</text></svg>`;
  }

  // Fitness curve of the genetic algorithm
  function chart(hist, big) {
    const W = 560, H = big ? 210 : 150, px = 34, vals = hist.flatMap(h => h.avg == null ? [h.best] : [h.best, h.avg]);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < .02) { lo -= .02; hi += .02; }
    const x = g => px + g / (hist.length - 1) * (W - px - 10), y = v => 14 + (1 - (v - lo) / (hi - lo)) * (H - 40);
    const P = k => hist.map((h, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(h[k]).toFixed(1)).join(" ");
    const area = P("best") + ` L${x(hist.length - 1)} ${H - 26} L${x(0)} ${H - 26} Z`;
    if (big) { window._bvx = x; window._bvy = y; }
    return `<svg viewBox="0 0 ${W} ${H}" class="bvsvg" role="img"><defs><linearGradient id="bvg${big ? 1 : 2}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a3df0" stop-opacity=".28"/><stop offset="1" stop-color="#6a3df0" stop-opacity="0"/></linearGradient></defs>
      <line x1="${px}" x2="${W - 10}" y1="${H - 26}" y2="${H - 26}" stroke="#e6e1fa"/>
      <text x="4" y="${y(hi) + 4}" font-size="10" fill="#5d5a73">${(hi * 100).toFixed(0)}</text><text x="4" y="${y(lo) + 4}" font-size="10" fill="#5d5a73">${(lo * 100).toFixed(0)}</text>
      <text x="${px}" y="${H - 8}" font-size="10" fill="#5d5a73">generation 0</text><text x="${W - 10}" y="${H - 8}" font-size="10" fill="#5d5a73" text-anchor="end">${hist.length - 1}</text>
      <path d="${area}" fill="url(#bvg${big ? 1 : 2})"/>
      ${hist[0].avg == null ? "" : `<path d="${P("avg")}" pathLength="1" class="draw" fill="none" stroke="#12b8a6" stroke-width="2.2" stroke-linecap="round"/>`}
      <path d="${P("best")}" pathLength="1" class="draw" fill="none" stroke="#6a3df0" stroke-width="3" stroke-linecap="round"/>
      ${big ? `<circle id="bv-mark" r="6" fill="#fff" stroke="#6a3df0" stroke-width="3"/>` : ""}</svg>`;
  }

  // The neural network, drawn from its real activations
  function net(info) {
    const W = 560, H = 236, gx = 70, hx = 300, ox = 500, hy = i => 14 + i * 13.5, gy = i => 24 + i * 36, max = Math.max(1, ...info.groups.map(g => g[1]));
    let lines = "";
    info.groups.forEach((g, gi) => info.h.forEach((h, hi) => { lines += `<line x1="${gx + 46}" y1="${gy(gi)}" x2="${hx}" y2="${hy(hi)}" stroke="#cdbdff" stroke-opacity="${(.06 + .22 * Math.min(1, g[1] / max)).toFixed(2)}"/>`; }));
    info.h.forEach((h, hi) => { lines += `<line x1="${hx}" y1="${hy(hi)}" x2="${ox}" y2="118" stroke="${h > 0 ? "#6a3df0" : "#12b8a6"}" stroke-opacity="${(.12 + .6 * Math.abs(h)).toFixed(2)}" stroke-width="${(.6 + 1.8 * Math.abs(h)).toFixed(1)}"/>`; });
    const boxes = info.groups.map((g, gi) => `<rect x="${gx - 56}" y="${gy(gi) - 13}" width="102" height="26" rx="9" fill="#6a3df0" fill-opacity="${(.08 + .55 * Math.min(1, g[1] / max)).toFixed(2)}" stroke="#cdbdff"/><text x="${gx - 5}" y="${gy(gi) + 4}" font-size="11" text-anchor="middle" fill="#0e0b1f" font-weight="600">${g[0]}</text>`).join("");
    const nodes = info.h.map((h, hi) => `<circle class="pulse" style="animation-delay:${hi * 110}ms" cx="${hx}" cy="${hy(hi)}" r="5.2" fill="${h > 0 ? "#6a3df0" : "#12b8a6"}" fill-opacity="${(.2 + .8 * Math.abs(h)).toFixed(2)}" stroke="#fff"/>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="bvsvg" role="img">${lines}${boxes}${nodes}<circle cx="${ox}" cy="118" r="26" fill="#6a3df0"/><text x="${ox}" y="123" font-size="14" fill="#fff" text-anchor="middle" font-weight="800">${Math.round(info.p * 100)}%</text>
      <text x="${hx}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d5a73">16 hidden units (violet: positive, teal: negative)</text><text x="${ox}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d5a73">will it work?</text></svg>`;
  }

  function chain(it, g) {
    const r = it.pl.res, ch = r.history[g].ch;
    return ch.map((gene, i) => `<span class="uc${gene === r.history[r.history.length - 1].ch[i] ? " main" : ""}">${esc(it.pl.flow.steps[i].name)}: ${esc(r.cand[i][gene])}</span>`).join("");
  }
  function place(it, g) {
    const m = $("bv-mark"); if (!m) return;
    const h = it.pl.res.history[g]; m.setAttribute("cx", window._bvx(g)); m.setAttribute("cy", window._bvy(h.best));
    $("bv-gl").textContent = `Generation ${g}: best plan scores ${(h.best * 100).toFixed(1)}, population average ${(h.avg * 100).toFixed(1)}`;
    $("bv-chain").innerHTML = chain(it, g);
  }

  function render() {
    const its = items(), box = $("brain-body");
    clearInterval(timer);
    if (!its.length) { box.innerHTML = `<div class="card bvempty"><svg class="i"><use href="#cpu"/></svg><p>Nothing to show yet. Describe a goal and the engines will have something to think about.</p><button type="button" class="btn dark" data-go="plan">Plan a goal</button></div>`; return; }
    if (sel >= its.length) sel = 0;
    const it = its[sel], ctx = it.ctx, F = window.SP.fuzzy, S = F.sets;
    const sc = F.score(it.tool, ctx), info = window.SP.neural.inspect(it.tool, ctx, sc.base), ns = window.SP.neural.stats(), res = it.pl.res;
    const ease = EASE[it.tool.skill] ?? .5, b = ctx.budget;
    const fired = sc.fired.map(f => `<li><span>${esc(f.text)}</span><i class="bvbar ${f.z >= .6 ? "up" : f.z <= .35 ? "dn" : ""}"><b style="width:${Math.round(Math.min(1, f.w) * 100)}%"></b></i><small>${f.id === "learned" ? "learning" : "strength " + f.w}</small></li>`).join("") || "<li><span>No special rule fired, so the default applies.</span></li>";
    const opts = its.map((x, k) => `<option value="${k}"${k === sel ? " selected" : ""}>${esc(x.pl.flow.name)}: ${esc(x.step)} with ${esc(x.tool.name)}</option>`).join("");
    const team = window.SP.state && window.SP.state.team;
    box.innerHTML = `<div class="bvpick"><label for="bv-sel">Look inside</label><select id="bv-sel">${opts}</select></div>
      <div class="pipe"><div class="stg"><small>1. Fuzzy logic</small><b>${sc.base}</b><span>scores ${esc(it.tool.name)}</span></div><i class="parrow"></i>
        <div class="stg"><small>2. Neural network</small><b>${sc.learned > 0 ? "+" : ""}${sc.learned}</b><span>${ns.n ? "learned from " + ns.n + " tap" + (ns.n > 1 ? "s" : "") : "no taps yet, so no change"}</span></div><i class="parrow"></i>
        <div class="stg hot"><small>Final fit</small><b>${sc.score}</b><span>${sc.label}</span></div><i class="parrow"></i>
        <div class="stg"><small>3. Genetic planner</small><b>${Math.round(res.fitness * 100)}</b><span>plan score for ${esc(it.pl.flow.name)}</span></div></div>

      <div class="card bvc"><h3>Fuzzy logic: the reasoning</h3><p class="note">Vague ideas like "low budget" are curves, so a value can be partly low and partly medium. Each rule fires with a strength, and the fit score is their weighted average.</p>
        <div class="bvtwo"><div><h4>Your budget</h4>${sets([["low", S.B.low, "#6a3df0"], ["medium", S.B.med, "#12b8a6"], ["high", S.B.high, "#e0a100"]], 3000, b == null ? null : Math.min(b, 3000), v => "₹" + v)}
          <p class="note">${b == null ? "No budget given, so budget rules stay quiet." : `₹${b}: low ${S.B.low(b).toFixed(2)}, medium ${S.B.med(b).toFixed(2)}, high ${S.B.high(b).toFixed(2)}`}</p></div>
        <div><h4>How easy ${esc(it.tool.name)} is</h4>${sets([["low", S.L.low, "#6a3df0"], ["medium", S.L.med, "#12b8a6"], ["high", S.L.high, "#e0a100"]], 1, ease, v => v.toFixed(1))}
          <p class="note">${esc(it.tool.skill)} level: ${ease}. Hard ${S.L.low(ease).toFixed(2)}, medium ${S.L.med(ease).toFixed(2)}, easy ${S.L.high(ease).toFixed(2)}</p></div></div>
        <h4>Rules that fired for ${esc(it.tool.name)}</h4><ul class="rl">${fired}</ul></div>

      <div class="card bvc"><h3>Genetic algorithm: the planner</h3><p class="note">${res.params.pop} candidate plans evolve over ${res.params.gen} generations by selection, crossover and mutation. Drag the slider or press play to watch the best plan change.</p>
        ${chart(res.history, true)}
        <div class="legend"><span><i style="background:#6a3df0"></i>best plan</span><span><i style="background:#12b8a6"></i>population average</span></div>
        <div class="bvctl"><button type="button" class="ghost" id="bv-play">Play</button><input type="range" id="bv-gen" min="0" max="${res.history.length - 1}" value="${res.history.length - 1}" aria-label="Generation"></div>
        <p class="note" id="bv-gl"></p><div class="row" id="bv-chain"></div>
        <p class="note">${res.exact == null ? "" : `Checking all ${res.space.toLocaleString("en-IN")} combinations found ${(res.exact * 100).toFixed(1)}. The genetic planner found ${(res.fitness * 100).toFixed(1)}, which is ${Math.round(res.fitness / res.exact * 100)}% of the best possible.`}</p>
        ${team ? `<h4>Team split</h4>${chart(team.history, false)}<p class="note">The team algorithm searched ${team.space.toLocaleString("en-IN")} possible splits and ended at ${(team.fitness * 100).toFixed(1)}.</p>` : ""}</div>

      <div class="card bvc"><h3>Neural network: the memory</h3><p class="note">This is its live state for ${esc(it.tool.name)} right now. Inputs on the left, 16 hidden units in the middle, and its answer on the right: the chance this pick works for you.</p>
        ${info ? net(info) : ""}
        <div class="row sumrow"><span class="uc main">Now says ${info ? Math.round(info.p * 100) : "?"}%</span><span class="uc">Pre-trained said ${info ? Math.round(info.p0 * 100) : "?"}%</span><span class="uc">Moves the score ${sc.learned > 0 ? "+" : ""}${sc.learned}</span><span class="uc">Confidence: ${ns.label}</span><span class="uc">${ns.n} taps</span></div>
        <div class="meter"><i style="width:${Math.round(ns.conf * 100)}%"></i></div>
        <p class="note">With few taps it stays close to what it was pre-trained to say, and it can never move a score more than ${ns.max} points.</p></div>`;
    $("bv-sel").addEventListener("change", e => { sel = +e.target.value; render(); });
    const slider = $("bv-gen"), gmax = res.history.length - 1;
    slider.addEventListener("input", () => { clearInterval(timer); $("bv-play").textContent = "Play"; place(it, +slider.value); });
    $("bv-play").addEventListener("click", e => {
      if (timer && e.target.textContent === "Pause") { clearInterval(timer); e.target.textContent = "Play"; return; }
      let g = 0; e.target.textContent = "Pause"; clearInterval(timer);
      timer = setInterval(() => { slider.value = g; place(it, g); if (g++ >= gmax) { clearInterval(timer); e.target.textContent = "Play"; } }, 120);
    });
    place(it, gmax);
  }
  window.SP.brain = { ready: true, render };
  setTimeout(() => { if (document.querySelector('.pg[data-pg="brain"]').classList.contains("on")) render(); }, 0);
  const visible = () => document.querySelector('.pg[data-pg="brain"]').classList.contains("on");
  document.addEventListener("sp:page", e => { if (e.detail === "brain") render(); else clearInterval(timer); });
  ["sp:planned", "sp:learned"].forEach(ev => document.addEventListener(ev, () => { if (visible()) setTimeout(render, 30); }));
})();
