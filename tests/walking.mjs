import assert from 'node:assert/strict';

export async function checkWalking(page, state) {
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
  const points = await Promise.all(['[data-walk="-1"]', '[data-walk="1"]', '#smash', '#grab'].map(async (selector, id) => {
    const box = await page.locator(selector).boundingBox();
    return {id, x: box.x + box.width / 2, y: box.y + box.height / 2};
  }));
  const [left, right, smash, grab] = points;
  async function moving(direction) {
    const {position} = await state();
    await page.waitForFunction(([start, sign]) => (window.__game.game.world.position - start) * sign > 50,
      [position, direction], {timeout: 3000});
  }

  await touch('touchStart', right);
  await moving(1);
  await touch('touchMove', {...left, id: right.id});
  await moving(-1);
  await touch('touchCancel');
  assert.equal((await state()).pointer, null);

  await touch('touchStart', right);
  await moving(1);
  await touch('touchStart', left);
  await moving(-1);
  await touch('touchEnd', left);
  await moving(1);
  await touch('touchStart', smash);
  await moving(1);
  assert.ok((await state()).towers.some(tower => tower.gone));
  await touch('touchEnd');

  await page.tap('#reset');
  await touch('touchStart', right);
  await touch('touchStart', grab);
  await touch('touchEnd', grab);
  await moving(1);
  await page.waitForFunction(() => window.__game.game.world.held?.lift === 1);
  await touch('touchMove', {...left, id: right.id});
  await moving(-1);
  // Turning swings the tower over the head, then it settles in front again.
  await page.waitForFunction(() => window.__game.game.world.held.side === -1);
  const carrying = await state();
  assert.equal(carrying.held.x, carrying.position - 116);
  const {width, height} = page.viewportSize();
  await page.screenshot({path: `screenshots/carry-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css'});
  const {held} = await state();
  await touch('touchStart', grab);
  assert.equal((await state()).flying.tower.index, held.tower.index);
  await moving(-1);
  await page.waitForFunction(() => window.__game.game.world.impact);
  const {lastThrow, impact} = await state();
  // Thrown left while walking left: the walk adds to the throw.
  assert.ok(lastThrow.vx < -420);
  assert.ok(impact.x < lastThrow.x);
  await touch('touchEnd');
  await session.detach();
  await page.tap('#reset');
}
