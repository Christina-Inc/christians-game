// Battle music checks. The music is a file the player picks on their own
// device, so none ships in the repo. Set MUSIC_FILE=/path/to/track.mp3 to test
// a real file locally; without it, only the no-music behaviour is checked.
import assert from 'node:assert/strict';

const tap = async (page, selector) => { await page.tap(selector); await page.waitForTimeout(150); };

export async function checkMusic(page) {
  const music = () => page.evaluate(() => window.__music());
  const { width, height } = page.viewportSize();
  const shot = name => page.screenshot({ path: `screenshots/${name}-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css' });
  await page.evaluate(async () => {
    window.__music = (await import('/engine/engine.js')).musicState;
    // Record every media element that starts, to prove tracks never stack.
    window.__players = new Set();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__players.add(this); return play.call(this); };
  });
  const file = process.env.MUSIC_FILE;
  if (!file) {
    assert.equal(await page.isHidden('#mute'), true);
    await tap(page, '#battle');
    assert.equal((await music()).playing, false);
    await tap(page, '#free');
    console.log('  music: no MUSIC_FILE, checked silent battle only');
    return;
  }

  await page.setInputFiles('#music-file', file);
  await page.waitForFunction(() => window.__music().hasTrack);
  assert.equal((await music()).playing, false, 'music waits for Battle');
  assert.equal(await page.isVisible('#mute'), true);

  await tap(page, '#battle');
  await page.waitForFunction(() => window.__music().playing && window.__music().time > 0.3);
  let state = await music();
  assert.equal(state.loop, true);
  assert.equal(state.volume, 0.35);
  await shot('music');

  // Rematch every way: ↻ restart, change monster, and Again after a result.
  for (const button of ['#reset', '#change', '#reset']) await tap(page, button);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { document.querySelector('#again').hidden = false; });
    await tap(page, '#again');
  }
  state = await music();
  assert.equal(state.starts, 1, 'rematches keep the one track going');
  assert.equal(await page.evaluate(() => window.__players.size), 1, 'only one media element ever played');

  await tap(page, '#mute');
  state = await music();
  assert.equal(state.muted, true);
  assert.equal(state.volume, 0);
  assert.equal(state.playing, true, 'mute silences without stopping');
  await tap(page, '#mute');
  assert.equal((await music()).volume, 0.35);

  // Loop: jump near the end of the real file and check it wraps around.
  const duration = await page.evaluate(() => {
    const [track] = window.__players;
    track.currentTime = track.duration - 1;
    return track.duration;
  });
  await page.waitForFunction(() => window.__music().time < 2 && window.__music().playing, null, { timeout: 8000 });
  assert.equal((await music()).starts, 1, 'looping is not a new start');

  await tap(page, '#free');
  state = await music();
  assert.equal(state.playing, false);
  assert.equal(state.time, 0);
  await tap(page, '#battle');
  await page.waitForFunction(() => window.__music().playing);
  assert.equal(await page.evaluate(() => window.__players.size), 1);
  await tap(page, '#free');

  // The pick is saved on this device: a reload restores it without asking.
  await page.reload();
  await page.tap('.big-button', { force: true });
  await page.waitForFunction(() => window.__game?.running);
  await page.waitForFunction(async () => (await import('/engine/engine.js')).musicState().hasTrack);
  console.log(`  music: real file ok (${duration.toFixed(0)}s track, looped)`);
}
