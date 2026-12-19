// Stage 7: a small neural network that learns from "worked / didn't work" taps. Plain JavaScript, runs on this device only.
window.SP = window.SP || {};
(function () {
  const VER = 1, KEY = "stackpilot.nn.v1", HID = 16, MAXD = 15;      // MAXD: the most it can move a score, in points
  const CATS = ["design", "writing", "coding", "presentations", "video-audio", "research", "data-automation", "hosting"];
  const EASE = { beginner: .9, intermediate: .55, expert: .25 }, COST = { "open-source": 0, free: 0, freemium: .35, paid: .85 };
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let tools = [], goals = [], tid = {}, IN = 0, W = null, W0 = null, n = 0, buf = [], inited = false, sig = "", pre = { err: null, n: 0 };

  // Input features: goal, category, tool traits, your limits, the rule-based score, and which tool it is
  function feats(tool, c, base) {
    const x = new Array(IN).fill(0); let k = 0;
    const gi = goals.indexOf(c.goal); if (gi >= 0) x[gi] = 1; k = goals.length;
    const ci = CATS.indexOf(tool.category); if (ci >= 0) x[k + ci] = 1; k += CATS.length;
    x[k++] = EASE[tool.skill] ?? .5; x[k++] = COST[tool.model] ?? .5;
    x[k++] = tool.trustScore == null ? .5 : tool.trustScore / 100; x[k++] = tool.trustScore == null ? 0 : 1;
    x[k++] = tool.platforms.some(p => ["win", "mac", "lin"].includes(p)) ? 1 : 0;
    x[k++] = c.budget == null ? 0 : window.SP.fuzzy.sets.B.low(c.budget);
    x[k++] = c.skill === "beginner" ? 1 : 0; x[k++] = c.skill === "expert" ? 1 : 0;
    x[k++] = c.urgency ? 1 : 0; x[k++] = c.privacy ? 1 : 0; x[k++] = c.offline ? 1 : 0; x[k++] = base / 100;
    const ti = tid[tool.id]; if (ti != null) x[k + ti] = 1;
    return x;
  }
  const initW = r => ({ w1: Array.from({ length: HID * IN }, () => (r() - .5) * .3), b1: Array(HID).fill(0), w2: Array.from({ length: HID }, () => (r() - .5) * .6), b2: 0 });
  function fwd(M, x) {
    const h = new Array(HID); let z = M.b2;
    for (let j = 0; j < HID; j++) { let s = M.b1[j]; const o = j * IN; for (let i = 0; i < IN; i++) if (x[i]) s += M.w1[o + i] * x[i]; h[j] = Math.tanh(s); z += M.w2[j] * h[j]; }
    return { h, p: 1 / (1 + Math.exp(-z)) };
  }
  function train(M, x, y, lr) {                                         // one step of gradient descent (cross-entropy)
    const f = fwd(M, x), d = f.p - y;
    for (let j = 0; j < HID; j++) {
      const dh = d * M.w2[j] * (1 - f.h[j] * f.h[j]), o = j * IN;
      M.w2[j] -= lr * d * f.h[j]; M.b1[j] -= lr * dh;
      for (let i = 0; i < IN; i++) if (x[i]) M.w1[o + i] -= lr * dh * x[i];
    }
    M.b2 -= lr * d;
  }
  const clone = o => JSON.parse(JSON.stringify(o));

  // Pre-training on synthetic examples so it starts neutral: it learns to mimic the rule-based score, nothing more.
  function pretrain() {
    const r = mulberry(7), pick = a => a[Math.floor(r() * a.length)];
    const sample = () => {
      const t = pick(tools), c = { goal: pick(goals), budget: pick([null, 0, 0, 200, 800, 3000]), skill: pick([null, "beginner", "beginner", "intermediate", "expert"]), urgency: r() < .25, privacy: r() < .2, offline: r() < .15, platform: r() < .15 ? pick(["and", "ios", "win", "mac", "lin"]) : null, platName: "x" };
      const base = window.SP.fuzzy.score(t, c, { noLearn: true }).score;
      return { x: feats(t, c, base), y: .12 + .76 * base / 100 };
    };
    const N = 6000; for (let i = 0; i < N; i++) { const s = sample(); train(W, s.x, s.y, .08 - .06 * i / N); }
    let e = 0; for (let i = 0; i < 400; i++) { const s = sample(); e += Math.abs(fwd(W, s.x).p - s.y); }
    pre = { err: Math.round(e / 400 / .76 * 100) / 100, n: N };
  }

  const save = () => { try { localStorage.setItem(KEY, dump()); } catch (e) {} };
  const dump = () => JSON.stringify({ v: VER, sig, n, buf, W, W0, pre }, (k, v) => typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v);
  function load(txt) {
    try {
      const d = JSON.parse(txt);
      if (d.v !== VER || d.sig !== sig || d.W.w1.length !== HID * IN || d.W0.w1.length !== HID * IN) return false;
      W = d.W; W0 = d.W0; n = d.n | 0; buf = d.buf || []; pre = d.pre || pre; return true;
    } catch (e) { return false; }
  }

  window.SP.neural = {
    ready: true,
    init(t, flows) {
      if (inited) return;
      tools = t; goals = flows.map(f => f.id); tools.forEach((x, i) => tid[x.id] = i);
      IN = goals.length + CATS.length + 11 + tools.length; sig = tools.map(x => x.id).join(",") + "|" + goals.join(",");
      let ok = false; try { const s = localStorage.getItem(KEY); if (s) ok = load(s); } catch (e) {}
      if (!ok) { W = initW(mulberry(42)); pretrain(); W0 = clone(W); n = 0; buf = []; save(); }
      inited = true;
    },
    // Score change from learning: how far the trained net has moved from its pre-trained self, shrunk while data is thin
    adjust(tool, ctx, base) {
      if (!inited || !n) return { delta: 0 };
      const x = feats(tool, ctx, base), raw = (fwd(W, x).p - fwd(W0, x).p) * 100;
      return { delta: Math.round(clamp(raw * (n / (n + 5)) * .3, -MAXD, MAXD)) };
    },
    feedback(tool, ctx, base, worked) {
      if (!inited) return;
      const s = { tid: tool.id, goal: ctx.goal, c: { goal: ctx.goal, budget: ctx.budget == null ? null : ctx.budget, skill: ctx.skill || null, urgency: !!ctx.urgency, privacy: !!ctx.privacy, offline: !!ctx.offline }, base, y: worked ? 1 : 0, t: Date.now() };
      buf = buf.filter(b => !(b.tid === s.tid && b.goal === s.goal)); buf.push(s); if (buf.length > 200) buf.shift(); n++;
      const X = b => feats(tools[tid[b.tid]], b.c, b.base), r = mulberry(1000 + n), pickB = () => buf[Math.floor(r() * buf.length)];
      // Rehearsal: alongside the new tap, replay old taps and re-teach neighbouring tools in the same situation what the rules said,
      // so the network learns "this tool failed here", not "everything in this situation failed".
      const anchor = b => {
        const same = r() < .5, peers = tools.filter(t => t.id !== b.tid && (!same || t.category === tools[tid[b.tid]].category)), t = peers[Math.floor(r() * peers.length)];
        if (!t) return null; const bs = window.SP.fuzzy.score(t, b.c, { noLearn: true }).score;
        return { x: feats(t, b.c, bs), y: .12 + .76 * bs / 100 };
      };
      for (let i = 0; i < 90; i++) {
        if (i % 3 === 0) train(W, X(s), s.y, .08);
        else if (i % 3 === 1) { const b = pickB(); train(W, X(b), b.y, .08); }
        else { const a = anchor(pickB()); if (a) train(W, a.x, a.y, .08); }
      }
      save();
    },
    // For Brain View: the real internal state for one tool
    inspect(tool, ctx, base) {
      if (!inited) return null;
      const x = feats(tool, ctx, base), f = fwd(W, x), f0 = fwd(W0, x), G = goals.length, sl = (a, b) => x.slice(a, b).reduce((s, v) => s + Math.abs(v), 0);
      return { h: f.h, p: f.p, p0: f0.p, groups: [["Goal", sl(0, G)], ["Category", sl(G, G + 8)], ["Tool traits", sl(G + 8, G + 13)], ["Your limits", sl(G + 13, G + 19)], ["Rule score", x[G + 19]], ["Which tool", sl(G + 20, IN)]] };
    },
    vote: (id, goal) => { const b = buf.find(x => x.tid === id && x.goal === goal); return b ? b.y : null; },
    stats() {
      const conf = n / (n + 20);
      return { n, worked: buf.filter(b => b.y).length, failed: buf.filter(b => !b.y).length, conf, label: !n ? "Not learning yet" : conf < .3 ? "Low" : conf < .6 ? "Medium" : "High", recent: buf.slice(-5).reverse(), pre, max: MAXD };
    },
    exportJSON: () => dump(),
    importJSON(txt) { if (!load(txt)) return false; save(); return true; },
    reset() { W = clone(W0); n = 0; buf = []; save(); }
  };
})();
