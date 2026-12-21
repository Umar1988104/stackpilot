// Profile: name, avatar, preferences, and control over the data stored on this device
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const KEY = "stackpilot.prefs.v1", today = () => new Date().toISOString().slice(0, 10);
  const DEF = { name: "", color: 0, skill: "", budget: null, notif: true, rm: false, adv: false, since: null };
  const COLORS = [["#6a3df0", "#8b5cf6"], ["#0d9488", "#34d399"], ["#e5484d", "#ff8a80"], ["#d97706", "#fbbf24"], ["#2563eb", "#60a5fa"], ["#db2777", "#f472b6"]];
  const SKILLS = ["", "beginner", "intermediate", "expert"];
  let P = Object.assign({}, DEF);
  try { Object.assign(P, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  const clean = () => {
    P.name = String(P.name || "").replace(/[<>]/g, "").trim().slice(0, 40);
    P.color = COLORS[P.color] ? P.color | 0 : 0; if (!SKILLS.includes(P.skill)) P.skill = "";
    P.budget = P.budget == null || P.budget === "" || isNaN(+P.budget) ? null : Math.max(0, Math.min(100000, Math.round(+P.budget)));
    P.notif = P.notif !== false; P.rm = !!P.rm; P.adv = !!P.adv; if (!P.since) P.since = today();
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
  clean(); save();
  window.SP.prefs = { get: () => P, set(patch) { Object.assign(P, patch); clean(); save(); apply(); document.dispatchEvent(new CustomEvent("sp:prefs")); } };

  const toast = m => window.SP.toast && window.SP.toast(m);
  function avatar(el) {
    el.style.background = `linear-gradient(135deg, ${COLORS[P.color][0]}, ${COLORS[P.color][1]})`;
    const who = P.name || (window.SP.auth && window.SP.auth.user && window.SP.auth.user.email) || "";
    if (who) el.textContent = who[0].toUpperCase(); else el.innerHTML = '<svg class="i"><use href="#user"/></svg>';
  }
  function counts() {
    const n = k => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return Array.isArray(v) ? v.length : v ? Object.keys(v).length : 0; } catch (e) { return 0; } };
    const taps = window.SP.neural ? window.SP.neural.stats().n : 0;
    $("pf-counts").innerHTML = `<li><b>${n("stackpilot.stacks.v1")}</b> saved stacks</li><li><b>${n("stackpilot.ratings.v1")}</b> tool ratings</li><li><b>${taps}</b> learning taps</li>`;
  }
  const advanced = () => window.SP.auth ? window.SP.auth.isAdmin() : P.adv;
  let adminLoaded = false;
  function adminTools() {   // the engine view is only downloaded for people allowed to see it
    if (adminLoaded || !advanced()) return; adminLoaded = true;
    const s = document.createElement("script"); s.src = "js/brain.js"; document.head.appendChild(s);
  }
  function apply() {
    avatar($("avatar")); avatar($("pf-av"));
    document.body.classList.toggle("rm", P.rm); $("pf-advcard").hidden = !advanced(); adminTools();
    $("pf-sw").querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", i === P.color));
    counts();
  }
  function init() {
    $("pf-since").textContent = P.since; $("pf-name").value = P.name; $("pf-skill").value = P.skill; $("pf-budget").value = P.budget == null ? "" : P.budget;
    $("pf-notif").checked = P.notif; $("pf-rm").checked = P.rm; $("pf-adv").checked = P.adv;
    $("pf-sw").innerHTML = COLORS.map((c, i) => `<button type="button" class="sw2" data-c="${i}" aria-label="Colour ${i + 1}" style="background:linear-gradient(135deg,${c[0]},${c[1]})"></button>`).join("");
    $("pf-sw").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) { window.SP.prefs.set({ color: +b.dataset.c }); } });
    $("pf-av").addEventListener("click", () => window.SP.prefs.set({ color: (P.color + 1) % COLORS.length }));
    $("pf-name").addEventListener("change", e => { window.SP.prefs.set({ name: e.target.value }); $("pf-name").value = P.name; toast("Profile saved"); });
    $("pf-skill").addEventListener("change", e => { window.SP.prefs.set({ skill: e.target.value }); toast("Preference saved"); });
    $("pf-budget").addEventListener("change", e => { window.SP.prefs.set({ budget: e.target.value }); $("pf-budget").value = P.budget == null ? "" : P.budget; toast("Preference saved"); });
    $("pf-notif").addEventListener("change", e => { window.SP.prefs.set({ notif: e.target.checked }); toast(e.target.checked ? "Notifications on" : "Notifications off"); });
    $("pf-rm").addEventListener("change", e => window.SP.prefs.set({ rm: e.target.checked }));
    $("pf-adv").addEventListener("change", e => { window.SP.prefs.set({ adv: e.target.checked }); toast(e.target.checked ? "Advanced tools shown below" : "Advanced tools hidden"); });

    const mine = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("stackpilot.")) o[k] = localStorage.getItem(k); } } catch (e) {} return o; };
    $("pf-export").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ app: "stackpilot", exported: today(), data: mine() }, null, 1)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "stackpilot-my-data.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast("Your data was downloaded");
    });
    $("pf-import").addEventListener("change", e => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      if (f.size > 2e6) { toast("That file is too large", "bad"); return; }
      f.text().then(t => {
        const o = JSON.parse(t); if (!o || o.app !== "stackpilot" || typeof o.data !== "object") throw 0;
        Object.keys(o.data).forEach(k => { if (k.startsWith("stackpilot.") && typeof o.data[k] === "string" && o.data[k].length < 1.5e6) localStorage.setItem(k, o.data[k]); });
        toast("Data imported. Reloading..."); setTimeout(() => location.reload(), 900);
      }).catch(() => toast("That is not a StackPilot data file", "bad"));
    });
    $("pf-delete").addEventListener("click", () => {
      if (!confirm("Delete everything StackPilot has saved on this device? This cannot be undone.")) return;
      Object.keys(mine()).forEach(k => localStorage.removeItem(k)); toast("All your data was deleted"); setTimeout(() => location.reload(), 900);
    });
    document.addEventListener("sp:auth", apply); document.addEventListener("sp:learned", counts); document.addEventListener("sp:page", e => { if (e.detail === "profile") counts(); });
    apply();
  }
  init();
})();
