// Pages (hash routes), tabs inside pages, and the bottom dock with its magnet effect
window.SP = window.SP || {};
(function () {
  const PAGES = { home: "Home", plan: "Plan", library: "Library", trust: "Trust", stack: "Stack Doctor", profile: "Profile", brain: "Engine view", roadmap: "Roadmap" };
  const GATED = { brain: 1, roadmap: 1 };                                   // only shown when "Advanced tools" is on
  const adv = () => window.SP.auth ? window.SP.auth.isAdmin() : !!(window.SP.prefs && window.SP.prefs.get().adv);
  const cur = () => { const h = location.hash.replace(/^#\/?/, "").split("/")[0]; return PAGES[h] ? h : "home"; };
  let pending = null;   // a locked page someone asked for, so we can take them there once they are unlocked
  function show(p) {
    const A = window.SP.auth;
    if (GATED[p] && A && A.enabled && !A.ready) { document.querySelectorAll(".pg").forEach(x => x.classList.remove("on")); return; }   // wait until we know who you are
    if (GATED[p] && !adv()) { pending = p; p = "home"; if (location.hash !== "#/home") history.replaceState(null, "", "#/home"); }
    document.querySelectorAll(".pg").forEach(x => x.classList.toggle("on", x.dataset.pg === p));
    document.querySelectorAll(".dock a").forEach(a => { const on = a.dataset.pg === p; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    document.title = p === "home" ? "StackPilot: Your AI Tool Navigator" : PAGES[p] + " | StackPilot";
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent("sp:page", { detail: p }));
  }
  window.SP.go = p => { if (cur() !== p) location.hash = "#/" + p; show(p); };
  window.addEventListener("hashchange", () => show(cur()));
  document.addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (g && !g.closest(".dock")) { e.preventDefault(); window.SP.go(g.dataset.go); } });
  document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.go && e.target.tagName !== "BUTTON") window.SP.go(e.target.dataset.go); });

  // Tabs inside a page: a .seg row of buttons switches the .tabp panels of the same group
  window.SP.tab = (group, tab) => {
    document.querySelectorAll(`.seg[data-group="${group}"] [data-tab]`).forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
    document.querySelectorAll(`.tabp[data-group="${group}"]`).forEach(p => p.classList.toggle("on", p.dataset.tab === tab));
  };
  document.addEventListener("click", e => { const b = e.target.closest(".seg [data-tab]"); if (b) window.SP.tab(b.closest(".seg").dataset.group, b.dataset.tab); });

  // Magnet: dock icons lean toward the pointer and lift a little
  const dock = document.querySelector(".dock"), items = [...dock.querySelectorAll("a")];
  const reset = a => { a.style.setProperty("--tx", "0px"); a.style.setProperty("--ty", "0px"); a.style.setProperty("--s", "1"); };
  dock.addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    items.forEach(a => {
      const r = a.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy), R = 90;
      if (d < R) { const f = 1 - d / R; a.style.setProperty("--tx", (dx * .22 * f).toFixed(1) + "px"); a.style.setProperty("--ty", (dy * .22 * f - 7 * f).toFixed(1) + "px"); a.style.setProperty("--s", (1 + .22 * f).toFixed(3)); } else reset(a);
    });
  });
  dock.addEventListener("pointerleave", () => items.forEach(reset));
  document.addEventListener("sp:auth", () => { if (pending && adv()) { const q = pending; pending = null; window.SP.go(q); } else show(cur()); });
  document.addEventListener("sp:prefs", () => { if (GATED[cur()] && !adv()) show("home"); });
  show(cur());
})();
