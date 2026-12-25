import { checkMusic } from './music.mjs';
import assert from 'node:assert/strict';
import { checkWalking } from './walking.mjs';

export async function beforePlay(page) {
  const { width, height } = page.viewportSize();
  assert.equal(await page.locator('#forms button').count(), 6);
  assert.ok(await page.isVisible('[data-type="space"][aria-pressed=true]'));
  await page.tap('[data-color="classic"]');
  await page.tap('[data-spikes="crystal"]');
  for (const size of [{width: height, height: width}, {width, height}]) {
    await page.setViewportSize(size);
    assert.ok(await page.locator('#tray button').evaluateAll(buttons => buttons.every(button => {
      const rect = button.getBoundingClientRect();
      return rect.width >= 88 && rect.height >= 88 && rect.left >= 0 && rect.right <= innerWidth &&
        rect.top >= 0 && rect.bottom <= innerHeight && button.contains(document.elementFromPoint(
          rect.left + rect.width / 2, rect.top + rect.height / 2));
    })));
    assert.ok(await page.isVisible('[data-color="classic"][aria-pressed=true]'));
    assert.ok(await page.isVisible('[data-spikes="crystal"][aria-pressed=true]'));
  }
  await page.waitForTimeout(420);
  await page.screenshot({path: `screenshots/mixed-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css'});
}

export async function check(page, failures, deviceName) {
  const state = () => page.evaluate(() => window.__game.game.world);
  const fight = () => page.evaluate(() => window.__game.game.battle);
  const { width, height } = page.viewportSize();
  const shot = name => page.screenshot({ path: `screenshots/${name}-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css' });
  assert.ok(await page.isVisible('#spiral'));
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#smash'), '::after').display), 'none',
    'no keyboard hints on iPad');
  assert.ok(await page.isHidden('#keyhelp'));
  assert.equal((await fight()).player.color, 'classic');
  assert.equal((await fight()).player.spikes, 'crystal');
  assert.equal((await fight()).player.type, 'space');
  assert.equal((await fight()).rival.type, 'ice');
  const sounds = () => page.evaluate(() => window.__game.game.noise.log.filter(entry => entry.played));
  const heard = name => page.waitForFunction(name => window.__game.game.noise.log.some(entry => entry.name === name && entry.played), name);
  await page.tap('[data-walk="1"]');
  await page.waitForFunction(() => window.__game.game.battle.player.x > 230);
  await page.waitForFunction(() => window.__game.game.battle.warning > 0);
  await shot('warning');
  await heard('growl');
  await page.waitForFunction(() => window.__game.game.battle.player.hp === 8);
  await heard('ouch');
  await page.tap('#reset');
  assert.equal((await fight()).player.hp, 8);
  await page.tap('#grab');
  assert.ok((await fight()).held);
  await page.tap('#grab');
  assert.ok((await fight()).held.queued);
  assert.equal((await fight()).rival.hp, 10);
  await page.waitForFunction(() => window.__game.game.battle.held?.age > .55);
  assert.ok((await fight()).held.y < -61);
  await page.waitForFunction(() => window.__game.game.battle.rival.hp === 7);
  const tossed = (await sounds()).map(entry => entry.name);
  assert.ok(tossed.indexOf('throw') < tossed.lastIndexOf('crash'), `throw then crash: ${tossed}`);
  await page.tap('#spiral');
  await page.waitForFunction(() => window.__game.game.battle.blast?.age > .45);
  await shot('battle');
  await page.waitForFunction(() => window.__game.game.battle.rival.hp === 4);
  await heard('boom');
  const log = await sounds();
  const breath = log.findLast(entry => entry.name === 'breath'), boom = log.findLast(entry => entry.name === 'boom');
  assert.ok(Math.abs(boom.at - breath.at - 1000) < 120, `breath hits after ${boom.at - breath.at} ms`);
  console.log(`  breath → boom ${Math.round(boom.at - breath.at)} ms (beam lands at 1000 ms)`);
  for (const hp of [2, 0]) {
    await page.waitForFunction(() => {
      const { player, rival, warning } = window.__game.game.battle;
      return warning > 0 && !player.attack && rival.x - player.x < 340;
    });
    await page.tap('#smash');
    await page.waitForFunction(expected => window.__game.game.battle.rival.hp === expected, hp);
    assert.equal((await fight()).rival.hp, hp);
  }
  assert.equal((await fight()).result, 'win');
  await page.waitForTimeout(700);
  await shot('win');
  await page.tap('#again');
  assert.notEqual((await fight()).rival.type, 'ice');
  assert.equal((await fight()).player.hp, 10);
  assert.equal((await fight()).rival.hp, 10);
  assert.ok(await page.isVisible('#spiral'));
  // A swing from far away whooshes past: start the monsters far apart so CI speed can't matter.
  await page.waitForFunction(() => !window.__game.game.battle.player.attack);
  const swung = await page.evaluate(() => {
    const battle = window.__game.game.battle;
    Object.assign(battle, { warning: 0, rest: .5 });
    Object.assign(battle.player, { x: 190, velocity: 0 });
    Object.assign(battle.rival, { x: 710, velocity: 0, attack: 0 });
    return performance.now();
  });
  await page.tap('#smash');
  await page.waitForFunction(since => window.__game.game.noise.log.some(entry => entry.name === 'miss' && entry.played && entry.at > since), swung);
  assert.equal((await fight()).rival.hp, 10);
  if (width > height) {
    const opponent = (await fight()).rival.type;
    await page.waitForFunction(() => window.__game.game.battle.result === 'loss', null, { timeout: 60000 });
    await shot('loss');
    await page.tap('#again');
    assert.equal((await fight()).result, null);
    assert.equal((await fight()).player.hp, 10);
    assert.equal((await fight()).rival.type, opponent);
  }
  const punch = await page.locator('#smash').boundingBox();
  for (let taps = 0; taps < 90 && !(await fight()).result; taps++) {
    await page.touchscreen.tap(punch.x + punch.width / 2, punch.y + punch.height / 2);
    await page.waitForTimeout(100);
  }
  assert.equal((await fight()).result, 'win');
  assert.ok((await fight()).player.hp < 10);
  const mashed = (await sounds()).filter(entry => entry.name === 'punch');
  for (let index = 1; index < mashed.length; index++) assert.ok(mashed[index].at - mashed[index - 1].at >= 110, 'punch sounds never pile up');
  for (const action of ['spiral', 'grab']) {
    await page.tap('#again');
    for (const hp of [7, 4, 1, 0]) {
      await page.waitForFunction(move => {
        const battle = window.__game.game.battle;
        return battle.result || (move === 'spiral' ? !battle.blast : !battle.flying && !battle.rebuild);
      }, action);
      assert.equal((await fight()).result, null, action);
      await page.tap(`#${action}`);
      if (action === 'grab') await page.tap('#grab');
      await page.waitForFunction(expected => window.__game.game.battle.rival.hp === expected, hp);
    }
    assert.equal((await fight()).result, 'win', action);
    assert.ok((await fight()).player.hp < 10, `${action} should not prevent retaliation`);
  }
  await page.tap('#free');
  assert.equal((await fight()).active, false);
  assert.equal((await state()).type, 'space');
  await checkWalking(page, state);
  await page.tap('#grab');
  assert.ok((await state()).held);
  await page.tap('#grab');
  await page.waitForFunction(() => window.__game.game.world.flying);
  await page.waitForFunction(() => !window.__game.game.world.flying);
  assert.ok((await state()).towers.filter(tower => tower.gone).length >= 2);
  const landed = (await sounds()).map(entry => entry.name);
  assert.ok(landed.lastIndexOf('throw') < landed.lastIndexOf('crash'), `free throw then crash: ${landed}`);
  await page.tap('#reset');
  assert.ok((await state()).towers.every(tower => !tower.gone));
  const before = await page.evaluate(() => performance.now());
  await page.tap('#smash');
  // The log keeps only recent sounds, so look for a crash newer than the tap.
  await page.waitForFunction(since => window.__game.game.noise.log.some(entry => entry.name === 'crash' && entry.played && entry.at > since), before);
  assert.equal((await sounds()).at(-1).name, 'crash');
  assert.ok((await state()).towers.some(tower => tower.gone));
  const initial = await state();
  await page.tap('[data-walk="1"]');
  await page.waitForFunction(position => window.__game.game.world.position > position, initial.position);
  await page.waitForFunction(() => window.__game.game.world.pointer === null);
  for (const type of ['ice', 'dragon', 'space', 'robot', 'classic', 'lava']) {
    await page.tap('#change');
    assert.ok(await page.isHidden('#controls'));
    await page.tap(`[data-type="${type}"]`);
    await page.tap('#explore');
    assert.equal((await state()).type, type);
    assert.ok(await page.isVisible('#spiral'));
    await page.tap('#reset');
    await page.tap('#spiral');
    await page.waitForFunction(() => window.__game.game.world.blast?.age > .5);
    await shot(`breath-${type}`);
    await page.waitForFunction(() => !window.__game.game.world.blast);
    const { towers } = await state();
    assert.ok(towers[2].gone && towers[3].gone && !towers[1].gone);
    await page.tap('#spiral');
    await page.tap('#reset');
    assert.equal((await state()).blast, null);
    await page.tap('#battle');
    await page.tap('#reset');
    await page.tap('#reset');
    assert.equal((await fight()).player.type, type);
    await page.tap('#spiral');
    await page.waitForFunction(() => window.__game.game.battle.blast?.age > .4);
    await page.tap('#spiral');
    assert.ok((await fight()).blast.age >= .4);
    await shot(`fight-${type}`);
    await page.waitForFunction(() => !window.__game.game.battle.blast);
    assert.equal((await fight()).rival.hp, 7);
    await page.tap('#free');
  }
  await checkMusic(page, deviceName);
}
