// Pages (hash routes), the bottom dock with its magnet effect, and the count-up on Home
window.SP = window.SP || {};
(function () {
  const PAGES = { home: "Home", plan: "Plan", library: "Library", trust: "Trust", stack: "Stack Doctor", brain: "Brain View", roadmap: "Roadmap" };
  const cur = () => { const h = location.hash.replace(/^#\/?/, ""); return PAGES[h] ? h : "home"; };
  function show(p) {
    document.querySelectorAll(".pg").forEach(x => x.classList.toggle("on", x.dataset.pg === p));
    document.querySelectorAll(".dock a").forEach(a => { const on = a.dataset.pg === p; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    document.title = (p === "home" ? "StackPilot: Your AI Tool Navigator" : PAGES[p] + " | StackPilot");
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent("sp:page", { detail: p }));
    if (p === "home") counts();
  }
  window.SP.go = p => { if (location.hash !== "#/" + p) location.hash = "#/" + p; show(p); };
  window.addEventListener("hashchange", () => show(cur()));
  document.addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); window.SP.go(g.dataset.go); } });
  document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.go) window.SP.go(e.target.dataset.go); });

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

  // Count-up numbers on Home, from the real data
  function counts() {
    document.querySelectorAll("[data-count]").forEach(el => {
      const to = +el.dataset.to || 0, t0 = performance.now();
      (function f(t) { const k = Math.min(1, (t - t0) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
    });
  }
  if (window.SP.ui && window.SP.ui.data) window.SP.ui.data().then(({ tools, flows }) => {
    document.getElementById("hs-a").dataset.to = tools.length; document.getElementById("hs-b").dataset.to = tools.filter(t => t.status !== "draft").length;
    document.getElementById("hs-c").dataset.to = flows.length; document.getElementById("hs-d").dataset.to = 3;
    if (cur() === "home") counts();
  });
  show(cur());
})();
