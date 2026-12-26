// Offline: after one online launch, the game opens and plays with no internet
// (Home Screen app included), and still picks up every new deployment.
//
//   setupOffline({ badge, idle })   start saving; show progress in `badge`
//   offlineState()                  { status, percent, updated } for tests
//
// The list of files to save is public/offline.json; every file the game loads
// must be in it (tests check). This module downloads a complete copy of them
// into the Cache API and ../sw.js serves that copy. Each launch, visit and
// return to the app asks the server (HEAD, ETag) whether anything changed and
// downloads only what did into a new copy. The new copy takes over once every
// file is in, so a half-finished download never breaks offline play and is
// resumed next time. Pages already open stay on the previous copy, which is
// kept until the next check.
//
// A new deployment reloads the page only while `idle()` is true (nothing to
// lose, e.g. a menu) and nobody has touched the screen since the game was
// opened or brought back. Otherwise it starts with the next launch, so a fight
// is never interrupted.
//
// The badge shows ✈️ and a percentage while the first copy is saving, ✈️ ✓
// once the game works offline, and ✈️ ! (with the percentage) when saving
// stopped before finishing; it carries on by itself when the internet is back.

const root = new URL("../", import.meta.url);
const COMPLETE = new URL("offline-complete", root).href;
const CHECK_GAP = 30_000; // don't ask the server again within 30 s

const state = { status: "off", percent: 0, updated: false };
let badge = null;
let idle = () => false;
let touched = false;
let checked = -Infinity;
let saving = null;

/** Current offline state, for tests: status is off | saving | ready | incomplete. */
export function offlineState() {
  return { ...state };
}

function show(status, percent = state.percent) {
  Object.assign(state, { status, percent });
  if (!badge) return;
  const labels = {
    saving: `Saving for offline play: ${percent}%`,
    ready: "Ready to play offline",
    incomplete: `Offline saving paused at ${percent}%. Connect to the internet to finish.`,
  };
  badge.hidden = status === "off";
  badge.dataset.status = status;
  badge.style.setProperty("--done", `${percent}%`);
  badge.textContent = status === "ready" ? "✈️ ✓" : `✈️ ${percent}%${status === "incomplete" ? " !" : ""}`;
  badge.setAttribute("aria-label", labels[status] ?? "");
}

/** Saved copies, oldest first, each { name, cache, complete }. */
async function copies() {
  const names = (await caches.keys()).filter((name) => name.startsWith("game-")).sort();
  return Promise.all(names.map(async (name) => {
    const cache = await caches.open(name);
    return { name, cache, complete: Boolean(await cache.match(COMPLETE)) };
  }));
}

// What a file on the server is: its ETag (Vercel uses a content hash).
const identity = (headers) => headers.get("etag") ?? `${headers.get("content-length")}:${headers.get("last-modified")}`;

// "no-store" skips the HTTP cache and tells sw.js to let the request through.
const ask = (url, method = "GET") => fetch(url, { method, cache: "no-store" }).then((response) => {
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
});

async function download(url, cache, progress) {
  const response = await ask(url);
  const headers = new Headers(response.headers);
  headers.set("x-offline-id", identity(response.headers));
  headers.delete("content-encoding"); // the body is already decoded
  headers.delete("content-length");
  const [body, counter] = response.body.tee();
  const stored = cache.put(url, new Response(body, { headers }));
  for (const reader = counter.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    progress(value.length);
  }
  await stored;
}

// One pass: compare every file with the server, download what changed into a
// new copy, and swap it in once complete. Resolves true if a newer copy took over.
async function refresh() {
  const { files } = await (await ask(new URL("offline.json", root))).json();
  const urls = files.map((file) => new URL(file, root).href);
  const all = await copies();
  const current = all.findLast((copy) => copy.complete);
  const heads = await Promise.all(urls.map(async (url) => {
    const { headers } = await ask(url, "HEAD");
    return { url, id: identity(headers), size: Number(headers.get("content-length")) || 0 };
  }));
  const savedIds = current && await Promise.all(urls.map(async (url) => (await current.cache.match(url))?.headers.get("x-offline-id")));
  const sameFiles = current && (await current.cache.keys()).length === urls.length + 1;
  const unchanged = sameFiles && heads.every((head, i) => head.id === savedIds[i]);
  for (const copy of all) if (copy !== current && (unchanged || copy.complete)) await caches.delete(copy.name);
  if (unchanged) return false;

  // Carry on with a download that stopped part way, or start a new copy.
  const name = all.findLast((copy) => !copy.complete && (!current || copy.name > current.name))?.name ?? `game-${Date.now()}`;
  const staging = await caches.open(name);
  const total = heads.reduce((sum, head) => sum + head.size, 0) || 1;
  let done = 0;
  const progress = (bytes) => {
    done += bytes;
    if (!current) show("saving", Math.min(99, Math.floor((done / total) * 100)));
  };
  for (const head of heads.sort((a, b) => a.size - b.size)) { // small files first: the game, then the song
    const have = await staging.match(head.url) ?? await current?.cache.match(head.url);
    if (have?.headers.get("x-offline-id") === head.id) {
      if (!(await staging.match(head.url))) await staging.put(head.url, have);
      progress(head.size);
    } else await download(head.url, staging, progress);
  }
  await staging.put(COMPLETE, new Response(JSON.stringify({ files, saved: new Date().toISOString() })));
  // Keep the copy open pages started on until the next check; sw.js keeps them on it.
  for (const old of await caches.keys()) if (old.startsWith("game-") && old !== name && old !== current?.name) await caches.delete(old);
  return Boolean(current);
}

async function save() {
  if (saving || !navigator.onLine || performance.now() - checked < CHECK_GAP) return saving;
  saving = (async () => {
    try {
      const run = () => refresh();
      const updated = await (navigator.locks ? navigator.locks.request("offline-save", run) : run());
      checked = performance.now();
      show("ready", 100);
      navigator.storage?.persist?.();
      // Only pages that came from an older saved copy need the new one.
      if (updated && navigator.serviceWorker.controller) state.updated = true;
      reloadIfIdle();
    } catch {
      if (state.status !== "ready") show("incomplete");
    } finally {
      saving = null;
    }
  })();
  return saving;
}

function reloadIfIdle() {
  if (state.updated && !touched && !document.hidden && idle()) location.reload();
}

/**
 * Makes the game playable offline. `badge` (optional element) shows saving
 * progress; `idle()` says whether a reload would lose nothing right now.
 */
export async function setupOffline(options = {}) {
  badge = options.badge ?? null;
  idle = options.idle ?? idle;
  if (!("serviceWorker" in navigator) || !window.caches || !isSecureContext) return show("off");
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { touched = true; }, true);
  await navigator.serviceWorker.register(new URL("sw.js", root), { scope: root.pathname, updateViaCache: "none" });
  show((await copies()).some((copy) => copy.complete) ? "ready" : navigator.onLine ? "saving" : "incomplete", 0);
  addEventListener("online", save);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    touched = false;
    reloadIfIdle();
    save();
  });
  // Let the game finish loading before downloading in the background.
  if (document.readyState === "complete") save();
  else addEventListener("load", save, { once: true });
}
