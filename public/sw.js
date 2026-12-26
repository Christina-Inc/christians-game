// Service worker: plays the game with no internet once engine/offline.js has
// saved a complete copy of every file in offline.json.
//
// It only reads. engine/offline.js (in the page) downloads and swaps the
// copies. Each copy is a cache named "game-<time>", complete once it holds the
// COMPLETE marker. Requests for saved files come from the newest complete copy,
// so one launch never mixes files from two deployments. Before the first
// complete copy everything goes to the network as usual.

const COMPLETE = "offline-complete";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

/** The newest complete saved copy, or null. */
async function snapshot() {
  const names = (await caches.keys()).filter((name) => name.startsWith("game-")).sort().reverse();
  for (const name of names) {
    const cache = await caches.open(name);
    if (await cache.match(COMPLETE)) return cache;
  }
  return null;
}

// iPad Safari asks for media in byte ranges and only plays 206 answers.
async function slice(response, range) {
  const blob = await response.blob();
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
  if (from === undefined) return response;
  const start = from ? Number(from) : Math.max(0, blob.size - Number(to));
  const end = from && to ? Math.min(Number(to), blob.size - 1) : blob.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${blob.size}` } });
  const headers = new Headers(response.headers);
  headers.set("content-range", `bytes ${start}-${end}/${blob.size}`);
  headers.set("content-length", end - start + 1);
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}

// Media players won't mix parts from the network with parts made here, so
// parts fetched before the copy is complete are made here too.
const copy = (response) => new Response(response.body, response);

async function answer(request) {
  const cache = await snapshot();
  const saved = cache && await cache.match(request.mode === "navigate" ? "index.html" : request, { ignoreSearch: true });
  const range = request.headers.get("range");
  if (!saved) return range ? copy(await fetch(request)) : fetch(request);
  return range ? slice(saved, range) : saved;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // "no-store" is engine/offline.js checking the server for a new deployment.
  if (request.method !== "GET" || request.cache === "no-store" || !request.url.startsWith(self.registration.scope)) return;
  const path = request.url.slice(self.registration.scope.length).split(/[?#]/)[0];
  if (request.mode === "navigate" && path !== "" && path !== "index.html") return;
  event.respondWith(answer(request));
});
