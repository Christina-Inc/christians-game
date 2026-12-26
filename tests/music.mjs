// Soundtrack checks, each in a fresh browser session (no saved state):
// nothing downloads before the first tap; the first creator touch starts the
// opening passage; Battle, Free Play and ✎ switch passages with one audio
// element; rematches and loops never restart or stack; mute carries across
// screens and reloads; music pauses in the background.
import assert from 'node:assert/strict';
import { devices } from 'playwright';

const countPlayers = () => {
  window.__players = new Set();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__players.add(this); return play.call(this); };
};

async function fresh(page, deviceName) {
  const context = await page.context().browser().newContext({ ...devices[deviceName] });
  const tab = await context.newPage();
  await tab.addInitScript(countPlayers);
  tab.songRequests = 0;
  tab.on('request', request => { if (request.url().includes('/music/')) tab.songRequests += 1; });
  await tab.goto(page.url());
  await tab.waitForSelector('#forms canvas');
  // waitForFunction does not await async predicates, so give them a sync accessor.
  await tab.evaluate(async () => { window.__music = (await import('/engine/engine.js')).musicState; });
  return { context, tab };
}

const state = tab => tab.evaluate(async () => (await import('/engine/engine.js')).musicState());
const playing = (tab, file) => tab.waitForFunction(file => {
  const s = window.__music();
  return s.track?.endsWith(file) && s.playing && s.time > 0.3;
}, file, { timeout: 10000 });
const tap = async (tab, selector) => { await tab.tap(selector); await tab.waitForTimeout(150); };

export async function checkMusic(page, deviceName) {
  const { width, height } = page.viewportSize();
  const layout = width > height ? 'landscape' : 'portrait';

  // 1. Straight to Battle from a fresh session: one tap, battle passage only.
  {
    const { context, tab } = await fresh(page, deviceName);
    await tap(tab, '#play');
    await playing(tab, 'battle.wav');
    const s = await state(tab);
    assert.equal(s.starts, 1);
    assert.equal(s.switches, 1, 'no opening passage played first');
    await context.close();
  }

  // 2. The full tour.
  const { context, tab } = await fresh(page, deviceName);
  assert.equal(await tab.locator('input[type=file]').count(), 0, 'no file picker');
  // Leaving the tab and coming back before any tap must not start music.
  for (const hidden of [true, false]) {
    await tab.evaluate(hidden => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  }
  await tab.waitForTimeout(1000);
  assert.equal(tab.songRequests, 0, 'no music downloads before the first tap');
  assert.equal((await state(tab)).playing, false);

  await tap(tab, '[data-color="classic"]'); // first creator touch
  await playing(tab, 'opening.wav');
  let s = await state(tab);
  assert.equal(s.loop, true);
  assert.equal(s.volume, 0.35);
  await tab.screenshot({ path: `screenshots/music-opening-${layout}.png`, scale: 'css' });

  await tap(tab, '#creator-mute');
  s = await state(tab);
  assert.equal(s.muted, true);
  assert.equal(s.volume, 0);
  assert.equal(s.playing, true, 'mute silences without stopping');

  await tap(tab, '#play');
  await playing(tab, 'battle.wav');
  s = await state(tab);
  assert.equal(s.muted, true, 'mute carries into the game');
  assert.equal(await tab.textContent('#mute'), '🔇');
  await tap(tab, '#mute');
  assert.equal((await state(tab)).volume, 0.2, 'battle music sits under the effects');
  await tab.screenshot({ path: `screenshots/music-battle-${layout}.png`, scale: 'css' });

  // Music dips under every recorded effect and comes back after it. The rival
  // is paused (a finished battle stops its moves) so only these clips play.
  await tab.evaluate(() => { window.__game.game.battle.result = 'win'; });
  for (const name of ['growl', 'punch', 'crash', 'breath']) {
    await tab.waitForFunction(name => window.__game.game.noise[name]() || null, name, { timeout: 3000 });
    await tab.waitForFunction(() => window.__music().duck < .45);
    await tab.waitForFunction(() => window.__music().duck > .95, null, { timeout: 4000 });
  }
  assert.equal((await state(tab)).playing, true, 'ducking never stops the music');
  await tab.evaluate(() => { window.__game.game.battle.result = null; });

  // Rematches never restart the battle passage.
  const before = await state(tab);
  await tap(tab, '#reset');
  for (let i = 0; i < 3; i++) {
    await tab.evaluate(() => { document.querySelector('#again').hidden = false; });
    await tap(tab, '#again');
  }
  await tap(tab, '#reset');
  await tab.waitForTimeout(800);
  s = await state(tab);
  assert.equal(s.starts, before.starts, 'rematch did not restart music');
  assert.equal(s.switches, before.switches, 'rematch did not change track');
  assert.ok(s.time > before.time, 'battle passage kept going');

  // Loop: 1 s before the end wraps to the start without a new start.
  await tab.evaluate(() => { const [t] = window.__players; t.currentTime = t.duration - 1; });
  await tab.waitForFunction(() => {
    const m = window.__music();
    return m.playing && m.time < 2 && m.track.endsWith('battle.wav');
  }, null, { timeout: 8000 });
  assert.equal((await state(tab)).starts, before.starts);

  // Leaving and coming straight back during the fade keeps the passage going.
  const steady = await state(tab);
  // Both presses in one go, so a slow machine cannot let the fade finish between them.
  await tab.evaluate(() => {
    for (const id of ['free', 'battle']) {
      const button = document.getElementById(id);
      for (const type of ['pointerdown', 'pointerup']) button.dispatchEvent(new PointerEvent(type, { bubbles: true }));
    }
  });
  await tab.waitForTimeout(900);
  s = await state(tab);
  assert.ok(s.track.endsWith('battle.wav') && s.playing);
  assert.equal(s.switches, steady.switches, 'quick there-and-back did not reload');
  const moved = (s.time - steady.time + s.duration) % s.duration; // the passage may loop meanwhile
  assert.ok(moved > 0.5 && moved < 10, `passage carried on from where it was (moved ${moved}s)`);

  // Scene changes fade to the next passage, on the same single element.
  await tap(tab, '#free');
  await playing(tab, 'free-play.wav');
  assert.equal((await state(tab)).volume, 0.35, 'Free Play keeps its level');
  await tap(tab, '#battle');
  await playing(tab, 'battle.wav');
  await tap(tab, '#free');
  await playing(tab, 'free-play.wav');
  await tap(tab, '#change');
  await playing(tab, 'opening.wav');
  assert.equal(await tab.evaluate(() => window.__players.size), 1, 'one audio element ever played');

  // Background: pause when hidden, resume when visible.
  const visibility = hidden => tab.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await visibility(true);
  assert.equal((await state(tab)).playing, false, 'paused in background');
  await visibility(false);
  await playing(tab, 'opening.wav');

  // Mute is remembered after a reload.
  await tap(tab, '#creator-mute');
  await tab.reload();
  await tab.waitForSelector('#forms canvas');
  assert.equal(await tab.textContent('#creator-mute'), '🔇');
  assert.equal((await state(tab)).muted, true);
  // Starting while the saved mute is on, then unmuting, must be audible.
  await tab.evaluate(async () => { window.__music = (await import('/engine/engine.js')).musicState; });
  await tap(tab, '[data-color="classic"]');
  await tab.waitForFunction(() => window.__music().playing);
  await tap(tab, '#creator-mute');
  s = await state(tab);
  assert.equal(s.muted, false);
  assert.equal(s.volume, 0.35);
  assert.equal(s.elementVolume, 1, 'the element itself is not left silent');
  await context.close();
  console.log('  music: first touch, scenes, mute, loop, rematch and background ok');
}
