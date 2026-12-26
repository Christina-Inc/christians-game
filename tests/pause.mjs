// Battle pause: ⏸ freezes the fight exactly (health, attacks, flying towers,
// walking, timers), blocks every other button, pauses the music without
// rewinding or stacking it, keeps mute, and one tap on ▶ carries on.
import assert from 'node:assert/strict';

const musicOf = page => page.evaluate(async () => (await import('/engine/engine.js')).musicState());
// Everything that moves or counts down in a fight.
const snapshot = page => page.evaluate(() => {
  const b = window.__game.game.battle;
  const pick = m => ({ x: m.x, hp: m.hp, attack: m.attack, hurt: m.hurt, velocity: m.velocity });
  return JSON.stringify({
    time: b.time, player: pick(b.player), rival: pick(b.rival), warning: b.warning, rest: b.rest,
    flying: b.flying, held: b.held, blast: b.blast, rebuild: b.rebuild, towerX: b.towerX, step: b.step,
    freeze: b.freeze, result: b.result
  });
});
const centre = async (page, selector) => {
  const box = await page.locator(selector).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** iPad: a mid-fight pause with a finger still on a walk arrow. Leaves a fresh, running fight. */
export async function checkPause(page, shot) {
  // waitForFunction does not await async predicates, so waits read a sync accessor.
  await page.evaluate(async () => { window.__music = (await import('/engine/engine.js')).musicState; });
  const fight = () => page.evaluate(() => window.__game.game.battle);
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });

  // The ⏸ button: big, on screen, not covered, and only in Battle.
  assert.ok(await page.isVisible('#pause'), 'pause shows in Battle');
  assert.ok(await page.locator('.row.top button:not([hidden])').evaluateAll(buttons => buttons.every(button => {
    const r = button.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.left >= 0 && r.right <= innerWidth &&
      button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  })), 'top row buttons (with ⏸) all fit and are tappable');

  if (!(await fight()).result) await page.tap('#reset');
  await page.tap((await fight()).result ? '#again' : '#reset');
  await page.waitForFunction(() => !window.__game.game.battle.result && window.__game.game.battle.player.hp === 10);
  await page.waitForFunction(() => window.__music().playing);
  const mutedBefore = (await musicOf(page)).muted;

  // Mid-fight: throw a tower and, while it flies, breathe and hold the walk arrow.
  await page.evaluate(() => Object.assign(window.__game.game.battle, { towerX: 370, rest: .4 }));
  await page.tap('#grab');
  await page.tap('#grab');
  await page.waitForFunction(() => window.__game.game.battle.flying);
  await page.tap('#spiral');
  const walkAt = await centre(page, '[data-walk="1"]');
  await touch('touchStart', { id: 11, ...walkAt });
  await page.waitForFunction(() => window.__game.game.battle.pointer !== null);
  const pauseAt = await centre(page, '#pause');
  await touch('touchStart', { id: 11, ...walkAt }, { id: 12, ...pauseAt }); // second finger taps ⏸
  await touch('touchMove', { id: 11, ...walkAt }); // ⏸ finger lifts, walking finger stays down
  const frozen = await snapshot(page);
  const song = await musicOf(page);
  let state = await fight();
  assert.equal(state.paused, true);
  assert.ok(state.flying || state.blast, 'paused mid-attack');
  assert.equal(state.pointer, null, 'pause lets go of the walking finger');
  assert.ok(await page.isVisible('#resume'));
  assert.equal(song.playing, false, 'music pauses');
  assert.ok(song.time > 0, 'music keeps its place');
  await page.waitForTimeout(400);
  await shot('paused');

  // Nothing moves, and taps on any button under the dim screen do nothing.
  for (const selector of ['#smash', '#grab', '#spiral', '#reset', '#free', '#mute', '[data-walk="-1"]', '#change']) {
    const at = await centre(page, selector);
    await page.touchscreen.tap(at.x, at.y);
  }
  await touch('touchEnd'); // the walking finger lifts while paused
  await session.detach();
  await page.waitForTimeout(700);
  assert.equal(await snapshot(page), frozen, 'the fight is frozen exactly');
  state = await fight();
  assert.equal(state.paused, true, 'only ▶ carries on');
  assert.equal(state.active, true);
  const still = await musicOf(page);
  assert.equal(still.playing, false, 'taps while paused never restart the music');
  assert.equal(still.time, song.time);
  assert.equal(still.muted, mutedBefore, 'mute untouched');
  assert.equal(await page.evaluate(() => document.querySelector('#controls').hidden), false, 'still in the game');

  // One tap on ▶: everything carries on from the same moment, one song, same place.
  const startsBefore = still.starts;
  const play = await centre(page, '#resume'); // ▶ pulses, so tap its middle like a finger
  await page.touchscreen.tap(play.x, play.y);
  assert.equal((await fight()).paused, false);
  assert.ok(await page.isHidden('#paused'));
  await page.waitForFunction(t => window.__game.game.battle.time > t, JSON.parse(frozen).time);
  await page.waitForFunction(() => window.__music().playing);
  const after = await musicOf(page);
  assert.ok(after.time >= song.time - .05 && after.time < song.time + 2, `music carries on from ${song.time} (now ${after.time})`);
  assert.equal(after.starts - startsBefore, 1, 'one track, resumed once');
  assert.equal(after.muted, mutedBefore);
  assert.equal(await page.evaluate(() => window.__players ? window.__players.size : 1), 1);
  await page.waitForFunction(() => window.__game.game.battle.rival.hp < 10, null, { timeout: 5000 });
  assert.equal((await fight()).pointer, null, 'no stuck walking after the break');
  const x = (await fight()).player.x;
  await page.waitForTimeout(500);
  assert.ok((await fight()).player.x <= x + 1, 'not walking on by itself');
}

/** Computer: H pauses, other keys are ignored, H/Enter or a click carries on. */
export async function checkPauseKeys(page) {
  const fight = () => page.evaluate(() => window.__game.game.battle);
  const key = page.keyboard;
  await key.down('KeyD');
  await page.waitForFunction(() => window.__game.game.battle.pointer === 'keys');
  await key.press('KeyH');
  assert.equal((await fight()).paused, true, 'H pauses');
  assert.equal((await fight()).pointer, null, 'held key let go');
  const frozen = await snapshot(page);
  for (const code of ['Space', 'KeyE', 'KeyF', 'KeyR', 'KeyP', 'KeyB', 'KeyM', 'Escape', 'ArrowLeft']) await key.press(code);
  await page.waitForTimeout(300);
  assert.equal(await snapshot(page), frozen, 'keys do nothing while paused');
  assert.equal((await fight()).paused, true);
  assert.equal(await page.evaluate(() => document.querySelector('#controls').hidden), false, 'still in the game');
  await key.up('KeyD');
  await key.press('Enter');
  assert.equal((await fight()).paused, false, 'Enter carries on');
  await page.waitForTimeout(200);
  assert.equal((await fight()).pointer, null, 'no stuck walking');
  await key.press('KeyH');
  assert.equal((await fight()).paused, true);
  await key.press('KeyH');
  assert.equal((await fight()).paused, false, 'H carries on');
  await page.click('#pause');
  assert.equal((await fight()).paused, true, 'click pauses');
  await page.click('#resume', { force: true }); // ▶ pulses forever
  assert.equal((await fight()).paused, false, 'click carries on');
}
