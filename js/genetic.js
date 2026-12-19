// Stage 4: genetic algorithm that picks one tool per step across the whole flow.
window.SP = window.SP || {};
(function () {
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  // Can tool A hand its output to tool B? Only real file formats are checked (txt is copy-paste, so always fine).
  function compat(a, b, out) {
    const real = (out || []).filter(x => x !== "txt");
    if (!real.length) return { score: 1, checked: false, warn: [] };
    const exp = real.some(f => a.exports.includes(f)), imp = real.some(f => b.imports.includes(f)), warn = [];
    if (!exp) warn.push(`${a.name} does not list ${real.join(" or ")} export`);
    if (!imp) warn.push(`${b.name} does not list ${real.join(" or ")} import`);
    return { score: exp && imp ? 1 : exp || imp ? .4 : .1, checked: true, formats: real, warn };
  }

  function plan(flow, tools, ctx) {
    const steps = flow.steps, n = steps.length;
    const cands = steps.map(s => tools.filter(t => t.category === s.category));
    const fit = cands.map(cs => cs.map(t => window.SP.fuzzy.score(t, ctx)));
    const cm = steps.map((s, i) => i === n - 1 ? null : cands[i].map(a => cands[i + 1].map(b => compat(a, b, s.out))));
    const minD = new Set(steps.map(s => s.category)).size;

    function fitness(ch) {
      let f = 0; ch.forEach((g, i) => f += fit[i][g].score / 100); f /= n;
      let c = 0, k = 0;
      for (let i = 0; i < n - 1; i++) { const x = cm[i][ch[i]][ch[i + 1]]; if (x.checked) { c += x.score; k++; } }
      c = k ? c / k : 1;
      const distinct = new Set(ch.map((g, i) => cands[i][g].id)).size;
      const focus = n > minD ? (n - distinct) / (n - minD) : 1;   // reward reusing one tool for repeated kinds of work
      return .55 * f + .3 * c + .15 * focus;
    }

    // Genetic algorithm
    const rnd = mulberry(hash(flow.id + JSON.stringify(ctx))), POP = 40, GEN = 30, history = [];
    const randGene = i => Math.floor(rnd() * cands[i].length);
    let pop = Array.from({ length: POP }, () => steps.map((_, i) => randGene(i)));
    let scored;
    for (let g = 0; g <= GEN; g++) {
      scored = pop.map(ch => ({ ch, f: fitness(ch) })).sort((a, b) => b.f - a.f);
      history.push({ gen: g, best: scored[0].f, avg: scored.reduce((s, x) => s + x.f, 0) / POP, ch: scored[0].ch.slice() });
      if (g === GEN) break;
      const pick = () => { let b = null; for (let k = 0; k < 3; k++) { const x = scored[Math.floor(rnd() * POP)]; if (!b || x.f > b.f) b = x; } return b.ch; };
      const next = scored.slice(0, 2).map(x => x.ch);                       // elitism
      while (next.length < POP) {
        const p = pick(), q = pick();
        next.push(p.map((gene, i) => { const v = rnd() < .5 ? gene : q[i]; return rnd() < .12 ? randGene(i) : v; })); // crossover + mutation
      }
      pop = next;
    }
    const best = scored[0];

    // Exhaustive search for comparison (only when the space is small)
    let space = 1; cands.forEach(c => space *= c.length);
    let exact = null;
    if (space <= 300000) {
      const ch = steps.map(() => 0); exact = -1;
      for (let x = 0; x < space; x++) {
        exact = Math.max(exact, fitness(ch));
        for (let i = 0; i < n; i++) { if (++ch[i] < cands[i].length) break; ch[i] = 0; }
      }
    }
    const choice = best.ch.map((g, i) => cands[i][g]);
    return {
      flow, choice, fitness: best.f, history, space, exact, cand: cands.map(cs => cs.map(t => t.name)),
      fits: best.ch.map((g, i) => fit[i][g]),
      links: best.ch.slice(0, -1).map((g, i) => cm[i][g][best.ch[i + 1]]),
      alts: cands.map((cs, i) => fit[i].filter((_, j) => j !== best.ch[i]).sort((a, b) => b.score - a.score).slice(0, 2).map(x => x.tool.name)),
      params: { pop: POP, gen: GEN }
    };
  }

  // Stage 6: second genetic algorithm. Assigns every task (a step with its chosen tool) to a person.
  const SK = ["beginner", "intermediate", "expert"];
  function assign(tasks, people) {
    const T = tasks.length, P = people.length;
    const any = people.some(p => p.strengths.length);
    // How well person p can handle task t: level vs the tool's skill level, plus a bonus for a stated strength
    const lvl = tasks.map(t => people.map(p => { const d = SK.indexOf(p.level) - SK.indexOf(t.tool.skill); return d >= 0 ? 1 : d === -1 ? .4 : .1; }));
    const sc = tasks.map((t, i) => people.map((p, j) => any ? .7 * lvl[i][j] + .3 * (p.strengths.includes(t.category) ? 1 : 0) : lvl[i][j]));
    const eff = tasks.map(t => 1 + .5 * SK.indexOf(t.tool.skill));      // harder tools take more effort
    function ev(ch) {
      let m = 0; const load = Array(P).fill(0);
      ch.forEach((p, i) => { m += sc[i][p]; load[p] += eff[i]; });
      m /= T; const mean = load.reduce((a, b) => a + b, 0) / P;
      const sd = Math.sqrt(load.reduce((s, x) => s + (x - mean) * (x - mean), 0) / P);
      const bal = P > 1 ? Math.max(0, 1 - sd / mean) : 1, idle = T >= P ? load.filter(x => x === 0).length / P : 0;
      return { f: .6 * m + .4 * bal - .2 * idle, m, bal, load };
    }
    const rnd = mulberry(hash(JSON.stringify(tasks.map(t => t.tool.id + t.category)) + JSON.stringify(people))), POP = 60, GEN = 60, history = [];
    let pop = Array.from({ length: POP }, () => tasks.map(() => Math.floor(rnd() * P))), scored;
    for (let g = 0; g <= GEN; g++) {
      scored = pop.map(ch => ({ ch, e: ev(ch) })).sort((a, b) => b.e.f - a.e.f);
      history.push({ gen: g, best: scored[0].e.f, avg: scored.reduce((s, x) => s + x.e.f, 0) / POP });
      if (g === GEN) break;
      const pick = () => { let b = null; for (let k = 0; k < 3; k++) { const x = scored[Math.floor(rnd() * POP)]; if (!b || x.e.f > b.e.f) b = x; } return b.ch; };
      const next = scored.slice(0, 2).map(x => x.ch);
      while (next.length < POP) { const a = pick(), b = pick(); next.push(a.map((v, i) => { const w = rnd() < .5 ? v : b[i]; return rnd() < .1 ? Math.floor(rnd() * P) : w; })); }
      pop = next;
    }
    const best = scored[0];
    const space = Math.pow(P, T); let exact = null;
    if (space <= 300000) { const ch = tasks.map(() => 0); exact = -1; for (let x = 0; x < space; x++) { exact = Math.max(exact, ev(ch).f); for (let i = 0; i < T; i++) { if (++ch[i] < P) break; ch[i] = 0; } } }
    return { assignment: best.ch, fitness: best.e.f, match: best.e.m, balance: best.e.bal, load: best.e.load, lvl: best.ch.map((p, i) => lvl[i][p]), history, space, exact, params: { pop: POP, gen: GEN } };
  }
  window.SP.genetic = { ready: true, plan, compat, assign };
})();
