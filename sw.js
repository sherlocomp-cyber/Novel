const V = "novel-v2", CORE = ["./", "index.html", "css/app.css", "js/00-pwa.js", "js/10-core.js", "js/20-library.js", "js/30-catatan.js", "js/40-tts.js", "js/50-ui.js", "js/60-extras.js", "js/70-init.js", "js/sw-register.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== "GET" || u.origin !== location.origin) return;
  if(r.mode === "navigate"){
    e.respondWith(fetch(r).then(x => { const cp = x.clone(); caches.open(V).then(c => c.put("index.html", cp)); return x; }).catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(x => { if(x.ok){ const cp = x.clone(); caches.open(V).then(c => c.put(r, cp)); } return x; }).catch(() => hit);
    return hit || net;
  }));
});
