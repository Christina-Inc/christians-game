// Offline play: one online launch saves the game, then a cold start with the
// server gone opens it and plays Battle (music, sounds, pause), Free Play and
// the monster maker. A new deployment arrives on the next online launch,
// reloads only on the untouched monster maker, never in a fight, and downloads
// only the files that changed. An open page keeps its saved copy through worker
// restarts and other tabs' updates; unused copies are deleted afterwards.
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
import { cp, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const port = 4175;
const url = `http://localhost:${port}/`;
const offline = page => page.evaluate(async () => (await import('/engine/engine.js')).offlineState());
const music = page => page.evaluate(async () => (await import('/engine/engine.js')).musicState());
// Polls `fn` in the page (waitForFunction doesn't await async predicates).
async function until(page, fn, what, tries = 50) {
  for (let i = 0; i < tries; i++) {
    if (await page.evaluate(fn).catch(() => false)) return;
    await page.waitForTimeout(200);
  }
  assert.fail(what);
}

/** Every file the game can load must be listed in public/offline.json. */
async function checkList() {
  const { files } = JSON.parse(await readFile(publicDir + 'offline.json', 'utf8'));
  const onDisk = (await readdir(publicDir, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile())
    .map(entry => relative(publicDir, join(entry.parentPath, entry.name)))
    .filter(file => !/(^sw\.js|^offline\.json|\.md|\.gitkeep)$/.test(file));
  const missing = onDisk.filter(file => !files.includes(file));
  assert.deepEqual(missing, [], `add these to public/offline.json so they work offline: ${missing.join(', ')}`);
  const gone = files.filter(file => !onDisk.includes(file));
  assert.deepEqual(gone, [], `public/offline.json lists files that don't exist: ${gone.join(', ')}`);
  return files.length;
}

async function deploy(site, version) {
  const file = site + 'index.html';
  const html = (await readFile(file, 'utf8')).replace(/<meta name="deploy"[^>]*>\n?/, '');
  await writeFile(file, html.replace('<title>', `<meta name="deploy" content="${version}">\n  <title>`));
  const script = site + 'game/studio.js'; // a second changed file, saved after index.html
  await writeFile(script, (await readFile(script, 'utf8')).replace(/\n\/\/ deploy \d+\n$/, '\n') + `// deploy ${version}\n`);
}
// Which deployment the worker serves this page (optionally as a byte range).
const servedDeploy = (page, range) => page.evaluate(async range => {
  const html = await (await fetch('/index.html', range ? { headers: { range } } : {})).text();
  return /name="deploy" content="(\d+)"/.exec(html)?.[1] ?? null;
}, range);
// The deployment in each complete saved copy, oldest first ('1' has no marker).
const savedDeploys = page => page.evaluate(async () => {
  const names = (await caches.keys()).filter(name => name.startsWith('game-')).sort();
  const copies = await Promise.all(names.map(async name => {
    const cache = await caches.open(name);
    if (!(await cache.match('/offline-complete'))) return null;
    return /name="deploy" content="(\d+)"/.exec(await (await cache.match('/index.html')).text())?.[1] ?? '1';
  }));
  return copies.filter(Boolean);
});
const latestIs = async (page, version) => (await savedDeploys(page)).at(-1) === version;
const deployed = page => page.locator('meta[name=deploy]').getAttribute('content', { timeout: 1000 }).catch(() => null);

export async function checkOffline(shots) {
  const fileCount = await checkList();
  // A copy of public/ to "redeploy" by editing; the 58 MB song is linked, not copied.
  const site = await mkdtemp(join(tmpdir(), 'site-')) + '/';
  await cp(publicDir, site, { recursive: true, filter: src => !src.endsWith('battle.wav') });
  await symlink(publicDir + 'music/battle.wav', site + 'music/battle.wav');
  const profile = await mkdtemp(join(tmpdir(), 'ipad-'));
  const { defaultBrowserType, ...ipad } = devices['iPad (gen 7) landscape'];
  const launch = (options = {}) => chromium.launchPersistentContext(profile, { ...ipad, ...options });
  let server = await serve(port, site);
  const stop = () => { server.closeAllConnections(); server.close(); };
  let context;
  try {
    // 1. First online launch: saves everything, badge goes from % to ✓.
    context = await launch();
    let page = context.pages()[0];
    await page.goto(url);
    await page.waitForSelector('#offline:not([hidden])');
    await page.waitForSelector('#offline[data-status=ready]', { timeout: 120000 });
    assert.equal(await page.textContent('#offline'), '✈️ ✓');
    const { usage } = await page.evaluate(() => navigator.storage.estimate());
    const saved = await page.evaluate(async () => {
      const names = (await caches.keys()).filter(name => name.startsWith('game-'));
      return { copies: names.length, entries: (await (await caches.open(names[0])).keys()).length };
    });
    assert.deepEqual(saved, { copies: 1, entries: fileCount + 1 }, 'one complete copy of every file');
    await page.screenshot({ path: `${shots}offline-ready-landscape.png` });
    await context.close();

    // 2. Cold start with no server and no network: everything still works.
    stop();
    context = await launch({ offline: true });
    page = context.pages()[0];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.waitForSelector('#forms canvas');
    await page.waitForSelector('#offline[data-status=ready]');
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await page.tap('#forms [data-type=lava]');
    await page.tap('#play');
    await until(page, async () => {
      const s = (await import('/engine/engine.js')).musicState();
      return window.__game.game.battle.active && s.playing && s.time > 0.5 && s.duration > 300;
    }, 'Battle music plays offline');
    for (const button of ['#smash', '#smash', '#spiral', '#grab']) { await page.tap(button); await page.waitForTimeout(350); }
    await page.waitForTimeout(1200);
    const played = await page.evaluate(() => window.__game.game.noise.log.filter(entry => entry.played).map(entry => entry.name));
    assert.ok(played.length > 0, 'recorded sound effects play offline');
    await page.tap('#mute');
    assert.equal((await music(page)).muted, true);
    await page.screenshot({ path: `${shots}offline-battle-landscape.png` });
    await page.tap('#pause');
    assert.equal(await page.evaluate(() => window.__game.game.battle.paused), true);
    assert.equal((await music(page)).playing, false, 'pause pauses the music');
    await page.tap('#resume', { force: true }); // ▶ pulses forever
    await until(page, async () => (await import('/engine/engine.js')).musicState().playing, '▶ carries the music on');
    await page.tap('#free');
    await page.tap('#smash');
    await page.tap('#change');
    await page.waitForSelector('#creator:not([hidden])');
    await page.setViewportSize({ width: 810, height: 1080 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}offline-ready-portrait.png` });
    assert.deepEqual(errors, [], 'no page errors offline');
    await context.close();

    // 3. Back online with a new deployment: an untouched monster maker reloads
    //    into it, and only the changed file is downloaded.
    await deploy(site, 2);
    server = await serve(port, site);
    context = await launch();
    page = context.pages()[0];
    const songDownloads = [];
    page.on('request', request => request.url().endsWith('battle.wav') && request.method() === 'GET' && request.resourceType() === 'fetch' && songDownloads.push(request));
    await page.goto(url);
    assert.equal((await music(page)).muted, true, 'mute is remembered');
    for (let i = 0; i < 100 && await deployed(page) !== '2'; i++) await page.waitForTimeout(200);
    assert.equal(await deployed(page), '2', 'new deployment loads on the monster maker');
    assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation')[0].type), 'reload', 'it opened from the saved copy, then reloaded');
    assert.equal(songDownloads.length, 0, 'unchanged song is not downloaded again');

    // 4. A deployment arriving mid-fight waits: no reload, the fight goes on,
    //    and the open page keeps its copy, also after the browser restarts the
    //    worker and while another tab saves a newer deployment.
    const first = page;
    await context.addInitScript(() => { const Audio = window.Audio; window.Audio = function () { return (window.__song = new Audio()); }; });
    await deploy(site, 3);
    page = await context.newPage();
    await page.goto(url);
    await page.tap('#play');
    await page.evaluate(() => { window.stillHere = true; });
    // Saved by this tab or the one still open from step 3, whichever checks first.
    for (let i = 0; i < 100 && !(await latestIs(page, '3')); i++) await page.waitForTimeout(200);
    assert.ok(await latestIs(page, '3'), 'the new deployment was saved');
    await page.waitForTimeout(1000);
    assert.equal(await page.evaluate(() => window.stillHere && window.__game.game.battle.active), true, 'fight not interrupted');
    assert.equal(await deployed(page), '2');
    assert.equal(await servedDeploy(page), '2', 'the open page keeps getting files from the copy it started on');
    assert.equal(await servedDeploy(page, 'bytes=0-'), '2', 'byte ranges too (how the song is played)');
    const devtools = await context.newCDPSession(page);
    await devtools.send('ServiceWorker.enable');
    await devtools.send('ServiceWorker.stopAllWorkers');
    assert.equal(await servedDeploy(page, 'bytes=0-'), '2', 'still the same copy after the worker restarts');
    await deploy(site, 4);
    const other = await context.newPage();
    await other.goto(url);
    // The other tab saves it and, sitting untouched on the monster maker, reloads into it.
    for (let i = 0; i < 100 && await deployed(other) !== '4'; i++) await other.waitForTimeout(200);
    assert.equal(await deployed(other), '4', 'the other tab moved to the next deployment');
    await page.waitForTimeout(500);
    assert.equal(await servedDeploy(page, 'bytes=0-'), '2', "another tab's update check doesn't take the copy away");
    // Tabs that didn't save it learn at their next check (here: coming back to
    // the foreground, at most every 30 s): the untouched step-3 tab reloads
    // into it, the fight only marks it for later.
    const comeBack = tab => tab.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))).catch(() => {});
    for (let i = 0; i < 25 && (await deployed(first) !== '4' || !(await offline(page)).updated); i++) {
      await Promise.all([comeBack(first), comeBack(page)]);
      await page.waitForTimeout(2000);
    }
    assert.equal(await deployed(first), '4', "an idle tab reloads into the copy another tab saved");
    assert.equal((await offline(page)).updated, true, 'the fight knows a newer copy is waiting');
    assert.equal(await page.evaluate(() => window.stillHere && window.__game.game.battle.active), true, 'and keeps fighting');
    assert.equal(await servedDeploy(page, 'bytes=0-'), '2');
    // Kept: the newest copy (4) and each open page's copy: 2 for this fight, and
    // whatever the step-3 tab and the other tab are on (an untouched tab may
    // have reloaded into a newer copy). Everything else goes.
    // Tidying runs on every page open and update check; pins younger than 10 s count as open.
    await page.waitForTimeout(10500);
    await other.evaluate(() => navigator.serviceWorker.controller.postMessage('tidy'));
    const inUse = async () => [...new Set([...await Promise.all([page, first, other].map(tab => servedDeploy(tab))), '4'])].sort();
    for (let i = 0; i < 60 && (await savedDeploys(page)).join() !== (await inUse()).join(); i++) await page.waitForTimeout(250);
    assert.deepEqual(await savedDeploys(page), await inUse(), 'copies in use are kept, unused ones go');
    assert.ok((await savedDeploys(page)).includes('2'), "the fight's copy is kept");
    assert.equal(await page.evaluate(() => window.__game.game.battle.active), true);
    await page.evaluate(() => { window.__song.currentTime = 200; }); // a jump far ahead asks the worker for new byte ranges
    await page.waitForTimeout(1500);
    const song = await page.evaluate(() => ({ playing: !window.__song.paused, time: window.__song.currentTime, error: window.__song.error?.message ?? null }));
    assert.ok(song.playing && song.time > 200 && !song.error, `the fight's song keeps playing from its copy: ${JSON.stringify(song)}`);

    // Old copies are deleted once no open page uses them.
    await page.close();
    await first.close();
    await other.waitForTimeout(10500); // a just-opened page's pin is trusted for 10 s
    await other.reload();
    for (let i = 0; i < 40 && (await savedDeploys(other)).join() !== '4'; i++) await other.waitForTimeout(250);
    assert.deepEqual(await savedDeploys(other), ['4'], 'once the fight is closed only the newest copy is left');
    assert.equal((await other.evaluate(() => caches.keys())).filter(name => name.startsWith('game-')).length, 1, 'no partial copies left either');

    // A deployment landing while a copy is being saved: index.html is saved
    // from deployment 5, then 6 lands just before studio.js is fetched. The
    // copy may only be marked complete once every file matches the server.
    await deploy(site, 5);
    stop();
    let studioDownloads = 0;
    server = await serve(port, site, async req => {
      if (req.method === 'GET' && req.url.startsWith('/game/studio.js') && ++studioDownloads === 1) await deploy(site, 6);
    });
    const saver = await context.newPage();
    await saver.goto(url);
    // Look at the caches from a page without the game, which may reload itself into the new copy.
    const inspector = await context.newPage();
    await inspector.goto(url + 'manifest.webmanifest');
    const newestDeploy = () => inspector.evaluate(async () => {
      for (const name of (await caches.keys()).filter(name => name.startsWith('game-')).sort().reverse()) {
        const cache = await caches.open(name);
        if (await cache.match('/offline-complete')) return /name="deploy" content="(\d+)"/.exec(await (await cache.match('/index.html')).text())?.[1];
      }
    }).catch(() => null);
    for (let i = 0; i < 150 && !['5', '6'].includes(await newestDeploy()); i++) await inspector.waitForTimeout(200);
    assert.ok(studioDownloads >= 1, 'the mid-way deployment happened while saving');
    const mixed = await inspector.evaluate(async () => {
      for (const name of (await caches.keys()).filter(name => name.startsWith('game-')).sort().reverse()) {
        const cache = await caches.open(name);
        if (!(await cache.match('/offline-complete'))) continue;
        const stale = [];
        for (const request of await cache.keys()) {
          if (request.url.endsWith('/offline-complete')) continue;
          const live = (await fetch(request.url, { method: 'HEAD', cache: 'no-store' })).headers.get('etag');
          if ((await cache.match(request)).headers.get('x-offline-id') !== live) stale.push(new URL(request.url).pathname);
        }
        return stale;
      }
    });
    assert.deepEqual(mixed, [], 'the first copy saved after the deployment is not a mix of 5 and 6');
    assert.equal(await newestDeploy(), '6');
    await context.close();
    stop();

    // 5. And the next launch, offline again, is the new deployment.
    context = await launch({ offline: true });
    page = context.pages()[0];
    await page.goto(url);
    assert.equal(await deployed(page), '6', 'the update was saved for offline play');
    assert.equal((await offline(page)).status, 'ready');
    await context.close();
    context = null;
    console.log(`  offline: ${fileCount} files saved (${(usage / 1e6).toFixed(1)} MB), cold offline start plays Battle with music + sounds, pause, Free Play; updates reload only when idle`);
  } finally {
    await context?.close();
    stop();
    await rm(site, { recursive: true, force: true });
    await rm(profile, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await checkOffline(fileURLToPath(new URL('./screenshots/', import.meta.url)));
  console.log('offline: ok');
}
