// Stage 2: understands the user's text. No paid AI: synonyms + TF-IDF + typo fixing + patterns.
window.SP = window.SP || {};
(function () {
  const SYN = {
    website: "website site webpage landing portfolio blog homepage web online store shop",
    app: "app application mvp prototype mobile android ios software",
    poster: "poster banner flyer logo graphic social instagram brochure invitation",
    presentation: "presentation deck slides slide pitch ppt powerpoint seminar talk",
    video: "video record youtube podcast vlog reel film shorts audio recording stream",
    research: "research thesis paper report study literature survey assignment analysis dissertation essay"
  };
  const STOP = new Set("a an the for to of and or my i want need with in on is it me we our us make build create launch do get that this some please using use would like be as at by from have has are am under within".split(" "));
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const PLAT = [[/\bandroid\b/, "and", "Android"], [/\b(iphone|ios|ipad)\b/, "ios", "iOS"], [/\bwindows\b/, "win", "Windows"], [/\b(mac|macos|macbook)\b/, "mac", "macOS"], [/\blinux\b/, "lin", "Linux"]];

  const KEEP = new Set("offline private urgent expert beginner android windows linux solo alone deadline tomorrow today confidential sensitive experienced advanced professional budget intermediate".split(" "));
  const sorted = s => s.split("").sort().join("");
  const tok = s => s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w && !STOP.has(w) && !/^\d+$/.test(w));
  // Edit distance where swapping two neighbouring letters counts as one mistake
  function lev(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; for (let j = 1; j <= b.length; j++) d[i][j] = i ? 0 : j; }
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }

  function build(flows) {
    const docs = flows.map(f => {
      const d = { f, tf: {} };
      tok([f.name, f.keywords.join(" "), SYN[f.id] || ""].join(" ")).forEach(t => d.tf[t] = (d.tf[t] || 0) + 1);
      return d;
    });
    const df = {};
    docs.forEach(d => Object.keys(d.tf).forEach(t => df[t] = (df[t] || 0) + 1));
    const idf = t => Math.log(1 + docs.length / df[t]);
    docs.forEach(d => d.norm = Math.sqrt(Object.keys(d.tf).reduce((s, t) => s + Math.pow(d.tf[t] * idf(t), 2), 0)));
    return { docs, df, idf, vocab: Object.keys(df) };
  }

  function run(ix, text) {
    const low = text.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, w => NUM[w]);
    let m;

    // 1. Constraints by pattern
    let budget = null;
    if ((m = low.match(/(?:₹|\b(?:rs\.?|inr))\s?(\d[\d,]*\.?\d*)\s?(k|lakh|thousand)?/)) || (m = low.match(/(\d[\d,]*\.?\d*)\s?(k|lakh|thousand)?\s?(?:rupees|\brs\b|\binr\b)/))) {
      budget = parseFloat(m[1].replace(/,/g, ""));
      if (m[2] === "k" || m[2] === "thousand") budget *= 1000;
      if (m[2] === "lakh") budget *= 100000;
    } else if (/\bfree\b|zero budget|no budget|without paying|\b0 budget/.test(low)) budget = 0;

    let team = null;
    if ((m = low.match(/\b(?:team|group) of (\d+)/) || low.match(/\b(\d+)\s*(?:people|members|friends|students|of us|person team)/) || low.match(/\bwe are (\d+)/))) team = +m[1];
    else if (/\b(solo|alone|myself|by myself|just me)\b/.test(low)) team = 1;

    const mix = [];
    low.replace(/(\d+)\s*(beginner|intermediate|expert|experienced|advanced|professional|novice|newbie)s?/g, (_, n, l) => {
      const lv = /begin|novice|newbie/.test(l) ? "beginner" : /inter/.test(l) ? "intermediate" : "expert";
      for (let i = 0; i < Math.min(+n, 8); i++) mix.push(lv);
    });
    if (mix.length && (!team || team < mix.length)) team = mix.length;
    while (mix.length && team && mix.length < team) mix.push("beginner");
    const skill = /beginner|newbie|novice|noob|no experience|first time|never (used|coded|done)/.test(low) ? "beginner"
      : /intermediate|some experience/.test(low) ? "intermediate"
      : /\b(expert|advanced|experienced|professional)\b/.test(low) ? "expert" : null;
    const urgency = /urgent|asap|today|tomorrow|deadline|quick|fast|this week|tonight/.test(low);
    const privacy = /private|confidential|sensitive|client data|medical|personal data|\bgdpr\b|secure/.test(low);
    const offline = /offline|no internet|without internet/.test(low);
    const pl = PLAT.find(p => p[0].test(low));

    // 2. Goal detection: synonyms + typo fixing + TF-IDF cosine similarity
    const qt = [], fixes = [];
    tok(low.replace(/₹\s?[\d,.]+\s?(k|lakh)?/g, " ")).forEach(w => {
      const s = w.replace(/s$/, "");
      if (ix.df[w]) return qt.push(w);
      if (ix.df[s]) return qt.push(s);
      if (w.length >= 5 && !KEEP.has(w)) {
        const lim = w.length >= 8 ? 2 : 1; let best = null, bd = 9;
        ix.vocab.forEach(v => {
          if (v[0] !== w[0] || Math.abs(v.length - w.length) > 1) return;
          const d = lev(w, v); if ((d <= lim || (d === 2 && sorted(w) === sorted(v))) && d < bd) { bd = d; best = v; }
        });
        if (best) { qt.push(best); fixes.push([w, best]); }
      }
    });
    const qtf = {}; qt.forEach(t => qtf[t] = (qtf[t] || 0) + 1);
    const qn = Math.sqrt(Object.keys(qtf).reduce((s, t) => s + Math.pow(qtf[t] * ix.idf(t), 2), 0)) || 1;
    const scored = ix.docs.map(d => {
      let dot = 0; for (const t in qtf) if (d.tf[t]) dot += qtf[t] * d.tf[t] * Math.pow(ix.idf(t), 2);
      return { d, s: dot / (qn * d.norm) };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const top = scored.length ? scored[0].s : 0;
    const chosen = scored.filter(x => x.s >= top * 0.4).slice(0, 3);
    const sum = chosen.reduce((a, x) => a + x.s, 0);
    const goals = chosen.map(x => ({ id: x.d.f.id, name: x.d.f.name, share: x.s / sum }));
    const cats = [...new Set(chosen.flatMap(x => x.d.f.steps.map(s => s.category)))];
    return { text, goals, cats, budget, team, mix: mix.length ? mix.slice(0, 8) : null, skill, urgency, privacy, offline, platform: pl ? pl[1] : null, platformName: pl ? pl[2] : null, fixes, confident: goals.length > 0 && goals[0].share >= 0.5 };
  }

  let ix = null, loading = null;
  window.SP.parser = {
    ready: true,
    parse: text => {
      if (ix) return Promise.resolve(run(ix, text));
      loading = loading || fetch("data/flows.json").then(r => r.json()).then(d => (ix = build(d.flows)));
      return loading.then(() => run(ix, text));
    }
  };
})();
