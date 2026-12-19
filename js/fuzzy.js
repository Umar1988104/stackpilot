// Stage 3: fuzzy engine. Membership functions + IF/THEN rules -> a fit score for each tool.
window.SP = window.SP || {};
(function () {
  // Membership functions: trapezoid(a,b,c,d) is 0 outside a..d and 1 between b..c
  const trap = (a, b, c, d) => x => (x < a || x > d) ? 0 : (x >= b && x <= c) ? 1 : x < b ? (x - a) / (b - a) : (d - x) / (d - c);
  const tri = (a, b, c) => trap(a, b, b, c);
  const B = { low: trap(0, 0, 200, 600), med: trap(300, 800, 1500, 2500), high: trap(1500, 3000, 1e9, 2e9) }; // monthly budget in rupees
  const L = { low: trap(0, 0, .25, .5), med: tri(.25, .5, .75), high: trap(.5, .75, 1, 1) };             // ease, trust: 0 to 1
  const C = { free: trap(0, 0, .1, .3), mid: tri(.15, .4, .65), high: trap(.5, .75, 1, 1) };             // cost level

  // What we can read from the draft catalog
  const EASE = { beginner: .9, intermediate: .55, expert: .25 };
  const COST = { "open-source": 0, free: 0, freemium: .35, paid: .85 };

  // Rules: [id, explanation, output z (0 poor .. 1 strong), strength(ctx, tool), weight]
  const RULES = [
    ["beg-easy", "Easy to start, which suits a beginner", 1, (c, a) => Math.min(c.sBeg, L.high(a.ease)), 1],
    ["beg-mid", "Takes some learning for a beginner", .5, (c, a) => Math.min(c.sBeg, L.med(a.ease)), .8],
    ["beg-hard", "Steep learning curve for a beginner", .1, (c, a) => Math.min(c.sBeg, L.low(a.ease)), 1],
    ["rush-easy", "Quick to learn, and you are in a hurry", 1, (c, a) => Math.min(c.sBeg, c.uHigh, L.high(a.ease)), 1],
    ["rush-any", "Quick to pick up when time is short", .8, (c, a) => Math.min(c.uHigh, L.high(a.ease)), .7],
    ["rush-hard", "Slow to learn when time is short", .2, (c, a) => Math.min(c.uHigh, L.low(a.ease)), .8],
    ["exp-ok", "Powerful option that suits an experienced user", .8, (c, a) => Math.min(c.sExp, L.low(a.ease)), .6],
    ["bud-free", "Free to use, which fits a tight budget", 1, (c, a) => Math.min(c.bLow, C.free(a.cost)), 1],
    ["bud-tier", "Has a free tier for a tight budget (limits not verified yet)", .6, (c, a) => Math.min(c.bLow, C.mid(a.cost)), .8],
    ["bud-paid", "Costs money, which clashes with a tight budget", .05, (c, a) => Math.min(c.bLow, C.high(a.cost)), 1],
    ["bud-room", "Your budget leaves room for it", .7, c => c.bMed, .5],
    ["priv-low", "Low data-safety trust for private data", .05, (c, a) => a.trust == null ? 0 : Math.min(c.pHigh, L.low(a.trust)), 1],
    ["priv-unk", "You mentioned private data, and this tool's data safety is not verified yet", .3, (c, a) => a.trust == null ? c.pHigh : 0, .9],
    ["priv-ok", "Good data-safety record for private data", 1, (c, a) => a.trust == null ? 0 : Math.min(c.pHigh, L.high(a.trust)), 1],
    ["off-yes", "Has a desktop app, so it can work offline", .9, (c, a) => c.off && a.desktop ? 1 : 0, .8],
    ["off-no", "No desktop app listed, so offline use is doubtful", .1, (c, a) => c.off && !a.desktop ? 1 : 0, .9],
    ["plat-yes", c => "Available on " + c.platName, .9, (c, a) => c.plat && a.plats.includes(c.plat) ? 1 : 0, 1],
    ["plat-no", c => "Not listed for " + c.platName, .1, (c, a) => c.plat && !a.plats.includes(c.plat) ? 1 : 0, 1],
    ["base", "No special preference found", .5, () => 1, .15]
  ];

  function context(x) {
    const b = x.budget;
    return {
      bLow: b == null ? 0 : B.low(b), bMed: b == null ? 0 : B.med(b), bHigh: b == null ? 0 : B.high(b),
      sBeg: x.skill === "beginner" ? 1 : 0, sExp: x.skill === "expert" ? 1 : 0,
      uHigh: x.urgency ? .9 : 0, pHigh: x.privacy ? .9 : 0, off: !!x.offline, plat: x.platform || null, platName: x.platName || ""
    };
  }
  function attrs(t) {
    return { ease: EASE[t.skill] ?? .5, cost: COST[t.model] ?? .5, trust: t.trustScore == null ? null : t.trustScore / 100,
      desktop: t.platforms.some(p => ["win", "mac", "lin"].includes(p)), plats: t.platforms };
  }
  const label = s => s >= 70 ? "Strong fit" : s >= 45 ? "Okay fit" : "Poor fit";

  // Score one tool. Weighted average of rule outputs (zero-order Sugeno), and keep every rule that fired.
  function score(tool, ctxIn, opt) {
    const c = context(ctxIn), a = attrs(tool);
    let num = 0, den = 0; const fired = [];
    RULES.forEach(r => {
      const w = r[3](c, a) * r[4]; if (w < .02) return;
      num += w * r[2]; den += w;
      if (r[0] !== "base") fired.push({ id: r[0], text: typeof r[1] === "function" ? r[1](c) : r[1], z: r[2], w: Math.round(w * 100) / 100 });
    });
    const base = Math.round(100 * num / den);
    // Stage 7: blend in what the neural network learned from your feedback (capped, and zero until you give feedback)
    const learned = !(opt && opt.noLearn) && window.SP.neural && window.SP.neural.ready ? window.SP.neural.adjust(tool, ctxIn, base).delta : 0;
    const s = Math.max(0, Math.min(100, base + learned));
    if (learned) fired.push({ id: "learned", text: learned > 0 ? `Your earlier feedback raised this by ${learned} points` : `Your earlier feedback lowered this by ${-learned} points`, z: learned > 0 ? .8 : .2, w: 2 });
    fired.sort((p, q) => q.w - p.w);
    return { tool, score: s, base, learned, label: label(s), fired,
      pros: fired.filter(f => f.z >= .6).map(f => f.text), cons: fired.filter(f => f.z <= .35).map(f => f.text) };
  }
  function rank(tools, category, ctx, n) {
    return tools.filter(t => t.category === category).map(t => score(t, ctx))
      .sort((p, q) => q.score - p.score || p.tool.name.localeCompare(q.tool.name)).slice(0, n || 3);
  }
  window.SP.fuzzy = { ready: true, score, rank, label, sets: { B, L, C }, rules: RULES.length };
})();
