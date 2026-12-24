import assert from 'node:assert/strict';

export async function check(page) {
  const state = () => page.evaluate(() => window.__game.game.world);
  await page.tap('#grab');
  assert.ok((await state()).held);
  await page.tap('#grab');
  await page.waitForFunction(() => !window.__game.game.world.flying);
  assert.ok((await state()).towers.filter(tower => tower.gone).length >= 2);
  await page.tap('#reset');
  assert.ok((await state()).towers.every(tower => !tower.gone));
  await page.tap('#smash');
  assert.ok((await state()).towers.some(tower => tower.gone));
  const initial = await state();
  await page.tap('[data-walk="1"]');
  await page.waitForFunction(position => window.__game.game.world.position > position, initial.position);
  await page.waitForFunction(() => window.__game.game.world.pointer === null);
  for (const type of ['ice', 'dragon', 'space', 'robot', 'classic', 'lava']) {
    await page.tap('#change');
    assert.equal((await state()).type, type);
    if (type === 'ice' || type === 'dragon') {
      await page.waitForTimeout(600);
      const { width, height } = page.viewportSize();
      await page.screenshot({ path: `screenshots/${type}-${width > height ? 'landscape' : 'portrait'}.png` });
    }
  }
}
