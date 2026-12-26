// Battle music checks for public/music/battle.wav: a fresh browser session
// starts the song from one Battle tap without downloading it at load, and it
// loops, mutes, never stacks on rematch and stops in Free Play.
import assert from 'node:assert/strict';
import { devices } from 'playwright';

// Counts every media element that starts playing, from page load on.
const countPlayers = () => {
  window.__players = new Set();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__players.add(this); return play.call(this); };
};
// waitForFunction does not await async predicates, so they read this sync accessor.
const installAccessor = async () => { window.__music = (await import('/engine/engine.js')).musicState; };
const musicOf = page => page.evaluate(async () => (await import('/engine/engine.js')).musicState());

/** Fresh session: one tap on the creator's ⚔️ Battle starts the music. */
async function freshBattle(page, deviceName) {
  const context = await page.context().browser().newContext({ ...devices[deviceName] });
  const fresh = await context.newPage();
  await fresh.addInitScript(countPlayers);
  let loaded = 0; // requests for the song before the Battle tap
  const count = request => { if (request.url().endsWith('/music/battle.wav')) loaded += 1; };
  fresh.on('request', count);
  await fresh.goto(page.url());
  await fresh.evaluate(installAccessor);
  await fresh.waitForSelector('#forms canvas');
  assert.equal(await fresh.locator('input[type=file]').count(), 0, 'no file picker');
  await fresh.waitForFunction(() => window.__music().hasTrack);
  await fresh.waitForTimeout(1500);
  fresh.off('request', count);
  assert.equal(loaded, 0, 'the song must not download before Battle');
  await fresh.tap('#play');
  await fresh.waitForFunction(() => {
    const s = window.__music();
    return s.playing && s.time > 0.5;
  }, null, { timeout: 10000 });
  const state = await musicOf(fresh);
  assert.equal(state.loop, true);
  assert.equal(state.volume, 0.2);
  assert.equal(state.starts, 1);
  assert.equal(await fresh.isVisible('#mute'), true);
  const { width, height } = fresh.viewportSize();
  await fresh.waitForTimeout(400);
  await fresh.screenshot({ path: `screenshots/music-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css' });
  await context.close();
  return { ...state, loaded };
}

/** Muting before the music has ever played, then unmuting in Battle, is audible. */
async function muteBeforeMusic(page, deviceName) {
  const context = await page.context().browser().newContext({ ...devices[deviceName] });
  const tab = await context.newPage();
  await tab.goto(page.url());
  await tab.waitForSelector('#forms canvas');
  await tab.evaluate(installAccessor);
  await tab.tap('#explore');
  await tab.tap('#mute');
  await tab.tap('#battle');
  await tab.waitForFunction(() => window.__music().playing);
  await tab.tap('#mute');
  const s = await musicOf(tab);
  assert.equal(s.muted, false);
  assert.equal(s.volume, 0.2);
  assert.equal(s.elementVolume, 1, 'the element itself is not left silent');
  await context.close();
}

export async function checkMusic(page, deviceName) {
  await page.evaluate(installAccessor);
  await muteBeforeMusic(page, deviceName);
  const music = () => musicOf(page);
  const tap = async selector => { await page.tap(selector); await page.waitForTimeout(150); };
  const fresh = await freshBattle(page, deviceName);

  // Same session as the rest of the test: rematch every way, never stacking.
  await page.evaluate(countPlayers);
  if ((await page.evaluate(() => window.__game.game.battle.active))) await tap('#free');
  const before = (await music()).starts;
  await tap('#battle');
  await page.waitForFunction(() => window.__music().playing);
  await tap('#reset');
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { document.querySelector('#again').hidden = false; });
    await tap('#again');
  }
  await tap('#reset');
  let state = await music();
  assert.equal(state.playing, true);
  assert.equal(state.starts - before, 1, 'rematches keep the one track going');
  assert.equal(await page.evaluate(() => window.__players.size), 1, 'only one media element ever played');

  await tap('#mute');
  state = await music();
  assert.equal(state.muted, true);
  assert.equal(state.volume, 0);
  assert.equal(state.playing, true, 'mute silences without stopping');
  await tap('#mute');
  assert.equal((await music()).volume, 0.2);

  // Effects come first: music dips under every recorded clip (growl, punch,
  // crash, breath...) and comes back once it ends.
  // Pause the rival (a finished battle stops its moves) so only our clips play.
  await page.evaluate(() => { window.__game.game.battle.result = 'win'; });
  for (const name of ['growl', 'punch', 'crash', 'breath']) {
    await page.waitForFunction(name => window.__game.game.noise[name]() || null, name, { timeout: 3000 });
    await page.waitForFunction(() => window.__music().duck < .45);
    await page.waitForFunction(() => window.__music().duck > .95, null, { timeout: 4000 });
  }
  assert.equal((await music()).playing, true, 'ducking never stops the music');
  await page.evaluate(() => { window.__game.game.battle.result = null; });

  // Loop: jump to 1 s before the end and check it wraps to the start.
  await page.evaluate(() => { const [t] = window.__players; t.currentTime = t.duration - 1; });
  await page.waitForFunction(() => {
    const s = window.__music();
    return s.playing && s.time < 2;
  }, null, { timeout: 8000 });
  assert.equal((await music()).starts - before, 1, 'looping is not a new start');

  await tap('#free');
  state = await music();
  assert.equal(state.playing, false);
  assert.equal(state.time, 0);
  await page.waitForTimeout(500);
  assert.equal((await music()).playing, false, 'Free Play stays quiet');
  console.log(`  music: fresh one-tap Battle ok, ${fresh.loaded} song requests before the tap, ${fresh.duration.toFixed(1)}s WAV looped, mute ok, no stacking`);
}
