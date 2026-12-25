// Films the same lift-and-throw script on a build, for before/after footage.
// Usage: node physics-film.mjs <url> <label>  -> screenshots/film-<label>-*.webm/png
import { chromium, devices } from 'playwright';
import { mkdir, rename } from 'node:fs/promises';

const [url, label] = process.argv.slice(2);
const browser = await chromium.launch();
await mkdir('screenshots/film', { recursive: true });

const tap = (page, id) => page.evaluate(id => {
  document.querySelector(id).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 77 }));
}, id);

async function film(device, layout) {
  const context = await browser.newContext({ ...devices[device], recordVideo: { dir: 'screenshots/film', size: devices[device].viewport } });
  const page = await context.newPage();
  const shot = name => page.screenshot({ path: `screenshots/film-${label}-${layout}-${name}.png` });
  await page.goto(url);
  await page.waitForSelector('#forms canvas');
  await page.tap('#explore');
  await page.waitForFunction(() => window.__game?.running);
  const setup = offsets => page.evaluate(offsets => {
    const world = window.__game.game.world;
    world.facing = 1; world.position = 1500; world.pointer = null;
    world.towers.forEach(tower => { tower.gone = true; });
    offsets.forEach((offset, index) => Object.assign(world.towers[index + 5], { gone: false, position: 1500 + offset }));
  }, offsets);

  // 1. Tower 250 in front: grab.
  await setup([250, 520]);
  await page.waitForTimeout(500);
  await tap(page, '#grab');
  await page.waitForTimeout(260);
  await shot('1-reach');
  await page.waitForTimeout(700);
  // 2. Turn around while carrying.
  await page.evaluate(() => { window.__game.game.world.facing = -1; });
  await page.waitForTimeout(140);
  await shot('2-turn');
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__game.game.world.facing = 1; });
  await page.waitForTimeout(700);
  // 3. Throw at the tower 520 out.
  await tap(page, '#grab');
  for (let index = 0; index < 14; index++) {
    await page.waitForTimeout(70);
    const { flying, impact } = await page.evaluate(() => window.__game.game.world);
    if (impact) { await shot('3-hit'); break; }
  }
  await page.waitForTimeout(900);
  // 4. Throw into an empty street.
  await setup([140]);
  await tap(page, '#grab');
  await page.waitForTimeout(800);
  await tap(page, '#grab');
  for (let index = 0; index < 30; index++) {
    await page.waitForTimeout(50);
    if (await page.evaluate(() => window.__game.game.world.impact)) { await page.waitForTimeout(90); await shot('4-miss'); break; }
  }
  await page.waitForTimeout(900);
  // 5. Battle: grab and throw.
  await page.tap('#battle');
  await page.evaluate(() => { window.__game.game.battle.rest = 99; });
  await page.waitForTimeout(400);
  await tap(page, '#grab');
  await page.waitForTimeout(250);
  await shot('5-battle-reach');
  await page.waitForTimeout(700);
  await tap(page, '#grab');
  for (let index = 0; index < 30; index++) {
    await page.waitForTimeout(40);
    if (await page.evaluate(() => window.__game.game.battle.debris)) { await shot('6-battle-hit'); break; }
  }
  await page.waitForTimeout(1200);
  // 6. Battle: walk backwards while throwing.
  await page.evaluate(() => { Object.assign(window.__game.game.battle, { rest: 99, warning: 0 }); window.__game.game.battle.player.x = 330; });
  await tap(page, '#grab');
  await page.waitForTimeout(1000);
  await page.evaluate(() => Object.assign(window.__game.game.battle, { pointer: 99, direction: -1 }));
  await page.waitForTimeout(200);
  await tap(page, '#grab');
  for (let index = 0; index < 30; index++) {
    await page.waitForTimeout(40);
    if (await page.evaluate(() => window.__game.game.battle.debris)) { await page.waitForTimeout(60); await shot('7-battle-back'); break; }
  }
  await page.evaluate(() => { window.__game.game.battle.pointer = null; });
  await page.waitForTimeout(1000);
  const video = page.video();
  await context.close();
  await rename(await video.path(), `screenshots/film-${label}-${layout}.webm`);
}

try {
  await film('iPad (gen 7) landscape', 'landscape');
  await film('iPad (gen 7)', 'portrait');
} finally {
  await browser.close();
}
