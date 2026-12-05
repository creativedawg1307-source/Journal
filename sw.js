// Keeps the journal working offline. App files: network first, so updates arrive.
// Libraries from the CDN: cached forever after the first load.
const APP = 'journal-app-v4';
const LIBS = 'journal-libs-v1';
const SHELL = ['./', './index.html', './worker.js', './icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('journal-') && k !== APP && k !== LIBS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  if (u.origin === location.origin) {
    e.respondWith(
      fetch(r).then((res) => {
        if (res.ok) { const cp = res.clone(); caches.open(APP).then((c) => c.put(r, cp)); }
        return res;
      }).catch(() => caches.match(r, { ignoreSearch: true }).then((m) => m || caches.match('./index.html')))
    );
    return;
  }

  if (u.host === 'cdn.jsdelivr.net' || u.host === 'cdnjs.cloudflare.com' || u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(LIBS).then((c) => c.match(r).then((m) => m || fetch(r).then((res) => {
        if (res.ok) c.put(r, res.clone());
        return res;
      })))
    );
  }
  // Hugging Face model files are cached by the speech library itself.
});
