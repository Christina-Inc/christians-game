import { checkMusic } from './music.mjs';
import { checkGuard } from './guard.mjs';
import assert from 'node:assert/strict';
import { checkWalking } from './walking.mjs';
import { checkPause } from './pause.mjs';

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
  await page.waitForFunction(() => window.__game.game.battle.warning > 0);
  await shot('warning');
  await heard('growl');
  const control = async selector => {
    const box = await page.locator(selector).boundingBox();
    return () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  const reset = await control('#reset');
  const forward = await control('[data-walk="1"]');
  const block = await control('[data-walk="-1"]');
  const smash = await control('#smash');
  const grab = await control('#grab');
  const blast = await control('#spiral');
  await checkGuard(page, reset, forward, block, () => shot('guard'));
  await page.waitForFunction(() => window.__game.game.battle.player.hp === 7);
  await heard('ouch');
  await reset();
  assert.equal((await fight()).player.hp, 7);
  // Tower out of reach: two quick taps. The first walks over, the second must not be dropped:
  // the tower is lifted only once the hands touch it, then thrown straight away.
  await page.evaluate(() => { const battle = window.__game.game.battle; battle.player.x = 230; battle.rival.x = 670; battle.towerX = 530; battle.rest = 1.5; battle.warning = 0; });
  await grab();
  assert.ok((await fight()).reaching && !(await fight()).held, 'too far: walk over, no lift yet');
  await grab();
  assert.ok((await fight()).queued || (await fight()).held?.queued, 'second tap is kept while walking over');
  const picked = await (await page.waitForFunction(() => {
    const held = window.__game.game.battle.held;
    return held && { queued: held.queued };
  })).jsonValue();
  assert.ok(picked.queued, 'kept tap becomes the throw');
  assert.ok((await fight()).grabGap <= 170 && (await fight()).grabGap >= 40, `lifted with hands on it: ${(await fight()).grabGap}`);
  assert.equal((await fight()).rival.hp, 10);
  // Read the height in the same frame: the quicker throw can leave the hands before a second query.
  const lifted = await (await page.waitForFunction(() => {
    const held = window.__game.game.battle.held;
    return held?.age > .55 && { y: held.y };
  })).jsonValue();
  assert.ok(lifted.y < -61);
  await page.waitForFunction(() => window.__game.game.battle.rival.hp === 7);
  const tossed = (await sounds()).map(entry => entry.name);
  assert.ok(tossed.indexOf('throw') < tossed.lastIndexOf('crash'), `throw then crash: ${tossed}`);
  await blast();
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
      return warning > 0 && !player.attack && rival.x - player.x < 340 &&
        window.__game.game.battle.time - window.__game.game.battle.lastPunch >= 1;
    });
    await block();
    await smash();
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
  await smash();
  await page.waitForFunction(since => window.__game.game.noise.log.some(entry => entry.name === 'miss' && entry.played && entry.at > since), swung);
  assert.equal((await fight()).rival.hp, 10);
  {
    const opponent = (await fight()).rival.type;
    await page.waitForFunction(() => window.__game.game.battle.result === 'loss', null, { timeout: 60000 });
    await shot('loss');
    await page.tap('#again');
    assert.equal((await fight()).result, null);
    assert.equal((await fight()).player.hp, 10);
    assert.equal((await fight()).rival.type, opponent);
  }
  for (let taps = 0; taps < 90 && !(await fight()).result; taps++) {
    await smash();
    await page.waitForTimeout(100);
  }
  assert.equal((await fight()).result, 'win');
  assert.ok((await fight()).player.hp <= 7);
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
      if (action === 'grab') {
        await grab();
        await grab();
      } else await blast();
      await page.waitForFunction(expected => window.__game.game.battle.rival.hp === expected, hp);
    }
    assert.equal((await fight()).result, 'win', action);
    assert.ok((await fight()).player.hp < 10, `${action} should not prevent retaliation`);
  }
  await checkPause(page, shot);
  await page.tap('#free');
  assert.equal((await fight()).active, false);
  assert.ok(await page.isHidden('#pause'), 'no pause in Free Play');
  assert.equal((await state()).type, 'space');
  await checkWalking(page, state);
  // Free Play, tower out of reach: two quick taps walk over, lift on contact, then throw.
  await page.evaluate(() => {
    const world = window.__game.game.world;
    world.towers.forEach(tower => { tower.gone = Math.abs(tower.position - world.position - world.facing * 290) > 5 && tower.index !== 9; });
    const target = world.towers.find(tower => !tower.gone && tower.index !== 9) || world.towers[8];
    Object.assign(target, { gone: false, position: world.position + world.facing * 300 });
    Object.assign(world.towers[9], { gone: false, position: world.position + world.facing * 650 });
  });
  await page.tap('#grab');
  assert.ok((await state()).reaching && !(await state()).held, 'free play: walk over first');
  await page.tap('#grab');
  await page.waitForFunction(() => window.__game.game.world.flying);
  assert.ok((await state()).grabGap <= 175, `free play: lifted with hands on it: ${(await state()).grabGap}`);
  await page.waitForFunction(() => window.__game.game.world.impact);
  assert.ok((await state()).impact.hit && (await state()).towers[9].gone, 'thrown tower hit the tower it touched');
  await page.tap('#reset');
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
  // The sound log keeps only the newest 60 entries, so compare times rather than its length.
  const before = await page.evaluate(() => performance.now());
  await page.tap('#smash');
  await page.waitForFunction(since => window.__game.game.noise.log.some(entry => entry.name === 'crash' && entry.played && entry.at > since), before);
  assert.equal((await sounds()).at(-1).name, 'crash');
  assert.ok((await sounds()).at(-1).at > before);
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
