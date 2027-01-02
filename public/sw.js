/*
 * EzyHotels service worker (handoff step 8): booking passes open without
 * internet after one visit.
 * - Pages: network first; a pass or My bookings page seen online is kept
 *   and shown offline. Other pages offline show /offline.
 * - Built files under /_next/static: kept once fetched (their names change
 *   with each build).
 * - Nothing from the API is kept here: the pass page saves its own copy of
 *   the booking on the device, so one guest's booking is never served to a
 *   request made with another token.
 */
const VERSION = "ezy-v1";
const PAGES = `${VERSION}-pages`;
const STATIC = `${VERSION}-static`;
const OFFLINE_URL = "/offline";
const KEEP_PAGES = [/^\/pass\/[0-9a-f-]{36}$/i, /^\/my-bookings$/, /^\/offline$/];

// The offline page and the built files it needs, so it works with no internet at all.
async function keepOfflinePage() {
  const res = await fetch(new Request(OFFLINE_URL, { cache: "reload" }));
  if (!res.ok) return;
  const html = await res.clone().text();
  await (await caches.open(PAGES)).put(OFFLINE_URL, res);
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || [])];
  const cache = await caches.open(STATIC);
  await Promise.all(files.map((f) => cache.add(f).catch(() => undefined)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    keepOfflinePage()
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function keepPage(url) {
  return KEEP_PAGES.some((re) => re.test(url.pathname));
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  // Client-side page data (React Server Components) for a kept page.
  const isRsc = request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (request.mode === "navigate" || (isRsc && keepPage(url))) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        // RSC answers vary by header; key them apart from the HTML.
        const key = isRsc ? `${url.pathname}?__rsc` : url.pathname;
        try {
          const res = await fetch(request);
          if (res.ok && keepPage(url)) cache.put(key, res.clone());
          return res;
        } catch (err) {
          const kept = await cache.match(key);
          if (kept) return kept;
          if (request.mode === "navigate") {
            const offline = await cache.match(OFFLINE_URL);
            if (offline) return offline;
          }
          throw err;
        }
      })(),
    );
  }
});
