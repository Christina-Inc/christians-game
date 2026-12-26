import assert from 'node:assert/strict';

export async function checkGuard(page, reset, forward, block, capture) {
  await page.evaluate(() => {
    const { battle } = window.__game.game;
    window.stepBattle = battle.update;
    battle.update = () => {};
  });
  try {
    await reset();
    await reset();
    const start = await page.evaluate(() => window.__game.game.battle.player.x);
    await forward();
    const position = await page.evaluate(() => {
      const { battle } = window.__game.game;
      for (let frame = 0; frame < 60 && !battle.warning; frame++) window.stepBattle(1 / 60);
      return battle.player.x;
    });
    assert.ok(position > start);
    const since = await page.evaluate(() => performance.now());
    await block();
    assert.ok(await page.evaluate(() => {
      const { battle } = window.__game.game;
      return battle.warning && battle.guarding && battle.player.hp === 10;
    }));
    await capture();
    const impact = await page.evaluate(since => {
      const { battle, noise } = window.__game.game;
      for (let frame = 0; frame < 120 && battle.guarding; frame++) window.stepBattle(1 / 60);
      return {
        guarding: battle.guarding, hp: battle.player.hp, recoil: battle.rival.velocity > 0,
        sounds: noise.log.filter(entry => entry.at >= since && entry.played).map(entry => entry.name)
      };
    }, since);
    assert.deepEqual(impact, { guarding: false, hp: 10, recoil: true, sounds: ['thump'] });
  } finally {
    await page.evaluate(() => {
      window.__game.game.battle.update = window.stepBattle;
      delete window.stepBattle;
    });
  }
}
