// Bump VERSION on every release so installed apps pick up the new files.
const VERSION = "0.13.0";
const CACHE = "stackpilot-" + VERSION;
const SHELL = [
  "./", "index.html", "manifest.json", "css/styles.css",
  "js/app.js", "js/parser.js", "js/fuzzy.js", "js/genetic.js", "js/neural.js", "js/flowchart.js", "js/ui.js", "js/doctor.js", "js/team.js", "js/brain.js", "js/extras.js", "js/site.js", "js/auth.js", "js/vendor/supabase.js", "js/notify.js", "js/profile.js", "privacy.html", "terms.html", "disclaimer.html", "data/site.json", "data/news.json", "js/router.js",
  "data/tools.json", "data/flows.json", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: "reload" }))))));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("stackpilot-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
  if (e.data === "GET_VERSION" && e.source) e.source.postMessage({ type: "VERSION", version: VERSION });
});

// Network first, so a deploy never shows a mix of old and new files. The cache is the offline fallback.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
