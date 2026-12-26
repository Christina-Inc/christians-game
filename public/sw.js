// Service worker: plays the game with no internet once engine/offline.js has
// saved a complete copy of every file in offline.json.
//
// engine/offline.js (in the page) downloads new copies; this worker serves
// them and deletes old ones. Each copy is a cache named "game-<time>",
// complete once it holds the COMPLETE marker. A page gets its files from the
// newest complete copy when it opens and stays on that copy until it closes or
// reloads, so a running fight never mixes files, or byte ranges of the song,
// from two deployments. Which copy each page uses is saved in the "offline-pins"
// cache, so it survives the browser stopping and restarting this worker.
// A copy is deleted only once it is neither the newest nor used by an open
// page (checked on every page open and after every update check). Before the
// first complete copy everything goes to the network as usual.

const COMPLETE = "offline-complete";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

/** The newest complete saved copy's name, or null. */
async function newest() {
  const names = (await caches.keys()).filter((name) => name.startsWith("game-")).sort().reverse();
  for (const name of names) if (await (await caches.open(name)).match(COMPLETE)) return name;
  return null;
}

// Page (client id) -> the copy it started on, kept in a cache so it outlives
// this worker, with a memory copy for speed.
const PINS = "offline-pins";
const pins = new Map();
const pinKey = (id) => `pins/${encodeURIComponent(id)}`;

async function pinOf(id) {
  if (!pins.has(id)) {
    const saved = await (await caches.open(PINS)).match(pinKey(id));
    pins.set(id, saved ? (await saved.json()).name : null);
  }
  return pins.get(id);
}

async function pin(id, name) {
  pins.set(id, name);
  await (await caches.open(PINS)).put(pinKey(id), Response.json({ name, at: Date.now() }));
}

/** The copy this request's page uses, or null before the first complete copy. */
async function snapshot(event) {
  // Opening (or reloading) a page always starts on the newest copy.
  const pinned = event.request.mode !== "navigate" && event.clientId && await pinOf(event.clientId);
  if (pinned && await caches.has(pinned)) return caches.open(pinned);
  const name = await newest();
  const id = event.resultingClientId || event.clientId;
  if (name && id) await pin(id, name);
  return name && caches.open(name);
}

// Deletes copies nobody needs: keeps the newest complete copy, a newer one
// still downloading, and every copy an open page uses. Forgets closed pages
// (a page that is still opening may not be listed yet, so pins younger than
// 10 s are kept).
async function tidy() {
  const open = new Set((await self.clients.matchAll({ includeUncontrolled: true })).map((client) => client.id));
  const store = await caches.open(PINS);
  const used = new Set();
  for (const request of await store.keys()) {
    const id = decodeURIComponent(new URL(request.url).pathname.split("/pins/")[1]);
    const { name, at } = await (await store.match(request)).json();
    if (open.has(id) || Date.now() - at < 10_000) used.add(name);
    else { pins.delete(id); await store.delete(request); }
  }
  // Names are "game-<time>", so anything newer than `latest` is a copy still
  // downloading or one completed while this runs: never touched here.
  const latest = await newest();
  if (!latest) return;
  for (const name of await caches.keys()) {
    if (name.startsWith("game-") && name < latest && !used.has(name)) await caches.delete(name);
  }
}

self.addEventListener("message", (event) => {
  if (event.data === "tidy") event.waitUntil(tidy());
});

// iPad Safari asks for media in byte ranges and only plays 206 answers.
async function slice(response, range) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
  if (from === undefined) return response; // several ranges: send the whole file
  const blob = await response.blob();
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

async function answer(event) {
  const { request } = event;
  const cache = await snapshot(event);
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
  event.respondWith(answer(event));
  if (request.mode === "navigate") event.waitUntil(tidy());
});
