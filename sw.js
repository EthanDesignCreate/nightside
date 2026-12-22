// Nightside offline support. Built by make-site.mjs, which fills in the version. Loads only this site's own files.
const CACHE = 'nightside-5e82eca483ab';
const PAGE = new URL('./', self.registration.scope).href;
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'].map(f => new URL(f, PAGE).href);
const WAIT = 2500; // on a weak signal, open the saved copy after this long

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // other sites under the same address share this storage, so remove only Nightside's old copies
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nightside-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isApp = r => r.ok && !r.redirected && (r.headers.get('content-type') || '').includes('text/html');

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  const at = u.origin + u.pathname;
  if (r.mode === 'navigate') {
    if (at === PAGE || at === PAGE + 'index.html') e.respondWith(openApp(e));
  } else if (FILES.includes(at)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(at)).catch(() => null).then(hit => hit || fetch(r)));
  }
});

// Newest version when there is a connection; the saved copy when there is none, it is too slow, or the server has a problem.
async function openApp(e) {
  // storage errors must never block the app, so they count as "no saved copy"
  const cache = await caches.open(CACHE).catch(() => null), saved = await cache?.match(PAGE).catch(() => null);
  const fresh = fetch(PAGE, { cache: 'no-cache' }).then(async res => {
    if (!isApp(res)) return null;
    await res.clone().blob(); // throws if the connection drops partway, so half a page is never shown
    await cache?.put(PAGE, res.clone()).catch(() => {});
    return res;
  }).catch(() => null);
  e.waitUntil(fresh);
  if (!saved) return (await fresh) || fetch(e.request);
  return (await Promise.race([fresh, new Promise(ok => setTimeout(ok, WAIT, null))])) || saved;
}
