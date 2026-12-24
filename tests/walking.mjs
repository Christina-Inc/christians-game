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
  const carrying = await state();
  assert.equal(carrying.held.x, carrying.position - 116);
  const {width, height} = page.viewportSize();
  await page.screenshot({path: `screenshots/carry-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css'});
  const {held} = await state();
  await touch('touchStart', grab);
  assert.equal((await state()).flying.tower.index, held.tower.index);
  await moving(-1);
  await page.waitForFunction(() => window.__game.game.world.flying?.released);
  const {flying} = await state();
  assert.ok(flying.target < flying.start);
  await page.waitForFunction(() => window.__game.game.world.impact);
  assert.equal((await state()).impact.x, flying.target);
  await touch('touchEnd');
  await session.detach();
  await page.tap('#reset');
}
