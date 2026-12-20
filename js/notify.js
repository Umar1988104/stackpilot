// Notifications (bell and panel), toasts, and the privacy notice
window.SP = window.SP || {};
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const SEEN = "stackpilot.seen.v1", LOCAL = "stackpilot.local.v1", VER = "stackpilot.ver.v1", ACK = "stackpilot.ack.v1";
  const today = () => new Date().toISOString().slice(0, 10);
  let news = [], snapshot = [];

  // Toasts: short confirmations that fade away
  window.SP.toast = (msg, kind) => {
    const box = $("toasts"); if (!box) return;
    const t = document.createElement("div"); t.className = "toast " + (kind || ""); t.textContent = msg; box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, 3200);
  };

  const enabled = () => !window.SP.prefs || window.SP.prefs.get().notif !== false;
  const all = () => news.concat(get(LOCAL, [])).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const unread = () => { const s = get(SEEN, []); return all().filter(n => !s.includes(n.id)); };
  function badge() {
    const n = enabled() ? unread().length : 0, b = $("bell-n");
    b.hidden = !n; b.textContent = n > 9 ? "9+" : n;
    $("bellbtn").setAttribute("aria-label", n ? `Notifications, ${n} unread` : "Notifications");
  }
  const TYPE = { update: "Update", catalog: "Catalog", tip: "Tip" };
  function render() {
    const l = all();
    $("npanel").innerHTML = `<div class="nh"><b>Notifications</b><button type="button" class="chip sm" id="n-read">Mark all read</button></div>` +
      (l.length ? `<ul>${l.map(n => `<li><button type="button" class="ni${snapshot.includes(n.id) ? " new" : ""}" ${n.go ? `data-go="${esc(n.go)}"` : ""} data-nid="${esc(n.id)}"><span class="nt">${TYPE[n.type] || "Note"}</span><b>${esc(n.title)}</b><span>${esc(n.body)}</span><small>${esc(n.date || "")}</small></button></li>`).join("")}</ul>` : '<p class="note">You are all caught up.</p>');
  }
  function markAll() { set(SEEN, all().map(n => n.id)); badge(); }
  function open() { snapshot = unread().map(n => n.id); render(); $("npanel").hidden = false; $("bellbtn").setAttribute("aria-expanded", "true"); }
  function close() { if ($("npanel").hidden) return; $("npanel").hidden = true; $("bellbtn").setAttribute("aria-expanded", "false"); markAll(); }
  $("bellbtn").addEventListener("click", e => { e.stopPropagation(); $("npanel").hidden ? open() : close(); });
  $("npanel").addEventListener("click", e => { if (e.target.closest("#n-read")) { markAll(); snapshot = []; render(); return; } if (e.target.closest("[data-nid]")) close(); });
  document.addEventListener("click", e => { if (!$("npanel").hidden && !e.target.closest("#npanel") && !e.target.closest("#bell")) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });

  // Local notices, such as "the app was updated"
  window.SP.notify = n => { const l = get(LOCAL, []); if (l.some(x => x.id === n.id)) return; l.unshift(Object.assign({ date: today(), type: "update" }, n)); set(LOCAL, l.slice(0, 20)); badge(); };
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => {
    if (!e.data || e.data.type !== "VERSION") return;
    const v = e.data.version, prev = get(VER, null), pv = $("pf-ver"); if (pv) pv.textContent = "Version " + v + ".";
    if (prev && prev !== v) window.SP.notify({ id: "v-" + v, title: "StackPilot was updated", body: "You are now on version " + v + ".", go: null });
    set(VER, v);
  });
  fetch("data/news.json").then(r => r.json()).then(d => { news = Array.isArray(d.items) ? d.items : []; badge(); }).catch(() => {});
  document.addEventListener("sp:prefs", badge);

  // Privacy notice, shown once
  if (!get(ACK, false)) $("consent").hidden = false;
  $("consent-ok").addEventListener("click", () => { set(ACK, true); $("consent").hidden = true; });
})();
