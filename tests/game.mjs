import assert from 'node:assert/strict';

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

export async function check(page) {
  const state = () => page.evaluate(() => window.__game.game.world);
  assert.equal((await state()).type, 'space');
  assert.equal((await state()).color, 'classic');
  assert.equal((await state()).spikes, 'crystal');
  assert.ok(await page.isVisible('#spiral'));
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
    assert.ok(await page.isHidden('#controls'));
    await page.tap(`[data-type="${type}"]`);
    await page.tap('#play');
    assert.equal((await state()).type, type);
    assert.equal((await state()).color, 'classic');
    assert.equal((await state()).spikes, 'crystal');
    assert.equal(await page.isVisible('#spiral'), type === 'space');
    if (type === 'space') {
      await page.tap('#reset');
      await page.tap('#spiral');
      await page.waitForFunction(() => window.__game.game.world.blast?.age > .5);
      const { width, height } = page.viewportSize();
      await page.screenshot({ path: `screenshots/spiral-${width > height ? 'landscape' : 'portrait'}.png`, scale: 'css' });
      await page.waitForFunction(() => !window.__game.game.world.blast);
      const { towers } = await state();
      assert.ok(towers[2].gone && towers[3].gone && !towers[1].gone);
      await page.tap('#spiral');
      await page.tap('#reset');
      assert.equal((await state()).blast, null);
    }
    if (type === 'ice' || type === 'dragon') {
      await page.waitForTimeout(600);
      const { width, height } = page.viewportSize();
      await page.screenshot({ path: `screenshots/${type}-${width > height ? 'landscape' : 'portrait'}.png` });
    }
  }
}
