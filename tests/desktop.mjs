// Computer play: keyboard only, then mouse only, in a desktop browser.
import assert from 'node:assert/strict';
import { checkGuard } from './guard.mjs';
import { checkPauseKeys } from './pause.mjs';

export async function checkDesktop(browser, port, shots) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://localhost:${port}/`);
  await page.waitForSelector('#forms canvas');
  const key = page.keyboard;
  const world = () => page.evaluate(() => window.__game.game.world);
  const fight = () => page.evaluate(() => window.__game.game.battle);
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 });
  const hint = selector => page.evaluate(s => getComputedStyle(document.querySelector(s), '::after').content, selector);

  // Monster maker: arrows move, Enter/Space picks, hints show.
  assert.ok(await page.isVisible('#keyhelp'));
  assert.equal(await hint('#play'), '"B"');
  await key.press('ArrowRight'); // focuses the chosen monster
  await key.press('ArrowRight');
  await key.press('Enter');
  assert.equal((await world()).type, 'lava');
  await key.press('ArrowDown');
  await key.press('Space');
  assert.equal(await page.locator('#tray [aria-pressed=true]').count(), 3);
  // Creator 🔊: M and Enter toggle it, its hint shows, and the key help sits
  // beside it (not under it) on common laptop sizes.
  const creatorMuted = () => page.getAttribute('#creator-mute', 'aria-pressed');
  assert.equal(await hint('#creator-mute'), '"M"');
  const first = await creatorMuted();
  await key.press('KeyM');
  assert.notEqual(await creatorMuted(), first, 'M mutes on the monster maker');
  await page.focus('#creator-mute');
  await key.press('Enter');
  assert.equal(await creatorMuted(), first, 'Enter on the focused 🔊 toggles it back');
  await page.evaluate(async () => { window.__music = (await import('/engine/engine.js')).musicState; });
  await page.waitForFunction(() => window.__music().playing && window.__music().track.endsWith('opening.wav'));
  for (const size of [{ width: 1366, height: 768 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    const [help, mute] = await Promise.all(['#keyhelp', '#creator-mute'].map(s => page.locator(s).boundingBox()));
    const apart = help.x + help.width <= mute.x || mute.x + mute.width <= help.x ||
      help.y + help.height <= mute.y || mute.y + mute.height <= help.y;
    assert.ok(apart, `key help and 🔊 overlap at ${size.width}×${size.height}`);
  }
  await page.screenshot({ path: `${shots}desktop-creator.png` });

  // Battle by keyboard: hold walk while punching, grab, throw, breath.
  await key.press('KeyB');
  await until(() => window.__game.running && window.__game.game.battle.active);
  assert.equal(await hint('#smash'), '"Space"');
  const start = (await fight()).player.x;
  await key.down('KeyD');
  await until(x => window.__game.game.battle.player.x > x + 20, start);
  await key.press('Space');
  assert.ok((await fight()).player.attack > 0);
  assert.equal((await fight()).pointer, 'keys');
  await page.waitForTimeout(300);
  assert.equal((await fight()).pointer, 'keys', 'still walking after a punch');
  await key.up('KeyD');
  await until(() => window.__game.game.battle.pointer === null);
  await key.down('ArrowLeft');
  await until(() => window.__game.game.battle.direction === -1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(200);
  assert.equal((await fight()).pointer, null, 'blur lets go of held keys');
  await key.up('ArrowLeft');
  const hp = (await fight()).rival.hp;
  await key.press('KeyE');
  // Too far to touch: the monster walks over to the tower first, then lifts it.
  await until(() => window.__game.game.battle.held);
  await key.press('KeyE');
  assert.ok((await fight()).held.queued);
  await until(hp => window.__game.game.battle.rival.hp <= hp - 3, hp);
  await key.press('KeyF');
  assert.ok((await fight()).blast);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}desktop-battle.png` });
  for (let presses = 0; presses < 120 && !(await fight()).result; presses++) {
    await key.press('Space');
    await page.waitForTimeout(110);
  }
  assert.ok((await fight()).result);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}desktop-result.png` });
  await key.press('Enter');
  assert.equal((await fight()).result, null, 'Enter is a rematch');
  await key.down('KeyD'); // walking survives the rematch reset
  await until(() => window.__game.game.battle.pointer === 'keys');
  await key.up('KeyD');
  await checkGuard(page, () => key.press('KeyR'), () => key.press('KeyD'),
    () => key.press('ArrowLeft'), () => page.screenshot({ path: `${shots}desktop-guard.png` }));
  await key.press('KeyR');
  await key.press('KeyR');
  assert.equal((await fight()).rival.hp, 10);
  await checkPauseKeys(page);
  await page.screenshot({ path: `${shots}desktop-pause.png` });

  // Free Play by keyboard: newest held key wins, punch while walking.
  await key.press('KeyP');
  assert.equal((await fight()).active, false);
  await key.down('ArrowRight');
  await until(() => window.__game.game.world.pointer === 'keys' && window.__game.game.world.facing === 1);
  await key.down('KeyA');
  await until(() => window.__game.game.world.facing === -1);
  await key.up('KeyA');
  await until(() => window.__game.game.world.facing === 1);
  await key.press('Space');
  assert.ok((await world()).towers.some(tower => tower.gone));
  assert.equal((await world()).pointer, 'keys');
  await key.up('ArrowRight');
  await until(() => window.__game.game.world.pointer === null);
  await key.press('KeyR');
  await key.press('KeyE');
  assert.ok((await world()).held);
  await key.press('KeyE');
  await until(() => window.__game.game.world.flying);
  await key.press('KeyF');
  const muted = await page.getAttribute('#mute', 'aria-pressed');
  await key.press('KeyM');
  assert.notEqual(await page.getAttribute('#mute', 'aria-pressed'), muted);
  await key.press('Escape');
  assert.ok(await page.isVisible('#creator'));
  await key.press('KeyP');
  assert.ok(await page.isVisible('#spiral'));

  // Mouse only: hold an arrow, click buttons, back to the maker and into Battle.
  await page.click('#reset');
  const arrow = await page.locator('[data-walk="1"]').boundingBox();
  const before = (await world()).position;
  await page.mouse.move(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
  await page.mouse.down();
  await until(p => window.__game.game.world.position > p + 40, before);
  await page.mouse.up();
  await until(() => window.__game.game.world.pointer === null);
  await page.click('#smash');
  assert.ok((await world()).attack > 0);
  await page.click('#change');
  await page.click('[data-type="robot"]');
  await page.click('#play');
  await until(() => window.__game.game.battle.active);
  assert.equal((await fight()).player.type, 'robot');
  await page.click('#spiral');
  assert.ok((await fight()).blast);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('desktop keyboard + mouse: ok');
}
