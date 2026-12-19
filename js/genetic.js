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
      history.push({ gen: g, best: scored[0].f, avg: scored.reduce((s, x) => s + x.f, 0) / POP });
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
      flow, choice, fitness: best.f, history, space, exact,
      fits: best.ch.map((g, i) => fit[i][g]),
      links: best.ch.slice(0, -1).map((g, i) => cm[i][g][best.ch[i + 1]]),
      alts: cands.map((cs, i) => fit[i].filter((_, j) => j !== best.ch[i]).sort((a, b) => b.score - a.score).slice(0, 2).map(x => x.tool.name)),
      params: { pop: POP, gen: GEN }
    };
  }
  window.SP.genetic = { ready: true, plan, compat };
})();
