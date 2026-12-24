// Battle music checks. The recording lives in public/music/battle.wav, which
// is git-ignored (private), so CI has no track: then only the silent,
// no-music behaviour is checked. With the file present, this checks a fresh
// browser session starts music from the one Battle tap, plus loop, mute and
// no stacking on rematch.
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { devices } from 'playwright';

const track = new URL('../public/music/battle.wav', import.meta.url);
const hasTrack = await access(track).then(() => true, () => false);

// Counts every media element that starts playing, from page load on.
const countPlayers = () => {
  window.__players = new Set();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__players.add(this); return play.call(this); };
};
const musicOf = page => page.evaluate(async () => (await import('/engine/engine.js')).musicState());

/** Fresh session: one tap on the creator's ⚔️ Battle starts the music. */
async function freshBattle(page, deviceName) {
  const context = await page.context().browser().newContext({ ...devices[deviceName] });
  const fresh = await context.newPage();
  await fresh.addInitScript(countPlayers);
  await fresh.goto(page.url());
  await fresh.waitForSelector('#forms canvas');
  assert.equal(await fresh.locator('input[type=file]').count(), 0, 'no file picker');
  await fresh.waitForFunction(async () => (await import('/engine/engine.js')).musicState().hasTrack);
  await fresh.tap('#play');
  await fresh.waitForFunction(async () => {
    const s = (await import('/engine/engine.js')).musicState();
    return s.playing && s.time > 0.5;
  }, null, { timeout: 10000 });
  const state = await musicOf(fresh);
  assert.equal(state.loop, true);
  assert.equal(state.volume, 0.35);
  assert.equal(state.starts, 1);
  assert.equal(await fresh.isVisible('#mute'), true);
  const { width, height } = fresh.viewportSize();
  await fresh.waitForTimeout(400);
  await fresh.screenshot({ path: `screenshots/music-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css' });
  await context.close();
  return state;
}

export async function checkMusic(page, deviceName) {
  const music = () => musicOf(page);
  const tap = async selector => { await page.tap(selector); await page.waitForTimeout(150); };
  if (!hasTrack) {
    assert.equal(await page.isHidden('#mute'), true);
    await tap('#battle');
    assert.equal((await music()).playing, false);
    await tap('#free');
    console.log('  music: no public/music/battle.wav, checked silent battles only');
    return;
  }

  const fresh = await freshBattle(page, deviceName);

  // Same session as the rest of the test: rematch every way, never stacking.
  await page.evaluate(countPlayers);
  if ((await page.evaluate(() => window.__game.game.battle.active))) await tap('#free');
  const before = (await music()).starts;
  await tap('#battle');
  await page.waitForFunction(async () => (await import('/engine/engine.js')).musicState().playing);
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
  assert.equal((await music()).volume, 0.35);

  // Loop: jump to 1 s before the end and check it wraps to the start.
  await page.evaluate(() => { const [t] = window.__players; t.currentTime = t.duration - 1; });
  await page.waitForFunction(async () => {
    const s = (await import('/engine/engine.js')).musicState();
    return s.playing && s.time < 2;
  }, null, { timeout: 8000 });
  assert.equal((await music()).starts - before, 1, 'looping is not a new start');

  await tap('#free');
  state = await music();
  assert.equal(state.playing, false);
  assert.equal(state.time, 0);
  console.log(`  music: fresh one-tap Battle ok, ${fresh.duration.toFixed(1)}s WAV looped, mute ok, no stacking`);
}
