// Physics probe: measures how lifting and throwing feel, so a change can be
// compared with the build before it. Usage:
//   node physics-probe.mjs [url] [label]   (default: serves ../public)
// Prints JSON to stdout and writes probe-<label>.json in screenshots/.
import { chromium, devices } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';

const label = process.argv[3] || 'after';
let url = process.argv[2];
let server;
if (!url) { server = await serve(4178); url = 'http://localhost:4178/'; }
const browser = await chromium.launch();
const results = {};

// Samples `pick` every frame for `seconds` in the page.
const sampler = `window.__sample = (pick, seconds, stop) => new Promise(done => {
  const rows = []; const begin = performance.now();
  const frame = () => {
    const time = (performance.now() - begin) / 1000;
    const game = window.__game.game;
    rows.push({time, ...pick(game.world, game.battle)});
    if (time > seconds || (stop && stop(game.world, game.battle))) return done(rows);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
});`;

async function open(device, mode) {
  const context = await browser.newContext({ ...devices[device] });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('#forms canvas');
  await page.tap(mode === 'battle' ? '#play' : '#explore');
  await page.waitForFunction(() => window.__game?.running);
  await page.evaluate(sampler);
  return { context, page };
}

// Free Play: leave only the listed towers (offsets from the monster) standing.
const only = (page, offsets, facing = 1) => page.evaluate(([offsets, facing]) => {
  const world = window.__game.game.world;
  world.facing = facing;
  world.position = 1500;
  world.towers.forEach(tower => { tower.gone = true; });
  offsets.forEach((offset, index) => Object.assign(world.towers[index + 5], { gone: false, position: 1500 + offset }));
}, [offsets, facing]);

const tap = (page, id) => page.evaluate(id => {
  document.querySelector(id).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 77 }));
}, id);

async function freePlay(device) {
  const { context, page } = await open(device, 'free');
  const out = {};
  const item = `(world) => { const item = world.held || world.flying; return item ? {x: item.x, y: item.y, lift: item.lift, released: !!item.released,
    index: item.tower.index, half: item.center} : {}; }`;
  const pick = `(world) => { const item = world.held || world.flying; return {pos: world.position, facing: world.facing,
    held: !!world.held, flying: !!world.flying, x: item?.x, y: item?.y, angle: item?.angle, half: item?.center, lift: item?.lift, released: !!item?.released,
    standing: world.towers.filter(t => !t.gone).map(t => t.index), impact: world.impact?.x}; }`;

  // A: only tower is 100 behind the monster.
  await only(page, [-100]);
  await tap(page, '#grab');
  let rows = await page.evaluate(`window.__sample(${pick}, 1.2)`);
  let grabbed = rows.find(row => row.held && row.y < -row.half - 2);
  out.behind = { picked: !!grabbed, turnedAround: rows.at(-1).facing === -1,
    towerSideWhenLifted: grabbed ? Math.round((1400 - grabbed.pos) * grabbed.facing) : null };

  // B: only tower is 250 in front.
  await page.tap('#reset');
  await only(page, [250]);
  await tap(page, '#grab');
  rows = await page.evaluate(`window.__sample(${pick}, 1.4)`);
  grabbed = rows.find(row => row.held && row.y < -row.half - 2);
  out.far = { picked: !!grabbed, gapWhenLifted: grabbed ? Math.round(1750 - grabbed.pos) : null,
    walkedToIt: Math.round(rows.at(-1).pos - 1500) };

  // C: carry, then turn around.
  await page.waitForFunction(() => window.__game.game.world.held?.lift === 1);
  await page.waitForTimeout(150);
  await page.evaluate(() => { const world = window.__game.game.world; world.facing = -world.facing; });
  rows = await page.evaluate(`window.__sample(${pick}, .6)`);
  const inside = rows.filter(row => Math.abs(row.x - row.pos) < 62 && row.y + row.half > -230);
  out.turn = { framesInsideBody: inside.length, closest: Math.round(Math.min(...rows.map(row => Math.abs(row.x - row.pos)))),
    highest: Math.round(Math.min(...rows.map(row => row.y + row.half))) };
  await page.screenshot({ path: `screenshots/probe-${label}-${device.includes('landscape') ? 'landscape' : 'portrait'}-carry.png` });

  // D: tap to throw while carrying -> how long until it leaves the hands?
  async function throwFrom(offsets, walking) {
    await page.tap('#reset');
    await only(page, offsets);
    await tap(page, '#grab');
    await page.waitForFunction(() => window.__game.game.world.held?.lift === 1, null, { timeout: 4000 });
    await page.waitForTimeout(120);
    if (walking) {
      await page.evaluate(() => { window.__game.game.world.pointer = 99; });
      await page.waitForTimeout(250);
    }
    const start = await page.evaluate(() => window.__game.game.world.position);
    await tap(page, '#grab');
    const rows = await page.evaluate(`window.__sample(${pick}, 2.5, world => !world.flying && !world.held)`);
    await page.evaluate(() => { window.__game.game.world.pointer = null; });
    const release = rows.find(row => row.released);
    const end = rows.at(-1);
    const flight = rows.filter(row => row.released);
    const last = flight.at(-1);
    return { releaseDelay: release ? +release.time.toFixed(2) : null, landDelay: +end.time.toFixed(2),
      landedFromMonster: last ? Math.round(last.x - start) : null, releaseX: release ? Math.round(release.x - start) : null,
      standing: end.standing, rows: flight };
  }
  const still = await throwFrom([150]);
  const walked = await throwFrom([150], true);
  out.throw = { standing: { ...still, rows: undefined }, walking: { ...walked, rows: undefined },
    walkingAddsDistance: walked.landedFromMonster - still.landedFromMonster };

  // E: contact. Target tower just beside where the old build landed (350 + 160).
  async function contact(offset) {
    const shot = await throwFrom([150, offset]);
    const target = 1500 + offset;
    // Gap between the thrown tower's edge (it spins) and the target's edge at its closest sampled frame (one frame of travel is ~8).
    const gap = row => Math.abs(row.x - target) - 41 - 41 * Math.abs(Math.cos(row.angle)) - row.half * Math.abs(Math.sin(row.angle));
    const closestGap = Math.round(Math.min(...shot.rows.map(gap)));
    return { targetFromMonster: offset, smashed: !shot.standing.includes(6), thrownTouchedTarget: closestGap <= 12, closestGap };
  }
  out.contact = { justPastLanding: await contact(520), nearTower: await contact(390), emptyStreet: await contact(1100) };
  await context.close();
  return out;
}

async function battle(device) {
  const { context, page } = await open(device, 'battle');
  const out = {};
  const pick = `(world, battle) => { const item = battle.held || battle.flying; return {px: battle.player.x, rx: battle.rival.x,
    held: !!battle.held, flying: !!battle.flying, x: item?.x, y: item?.y, half: item?.half, vx: battle.flying?.vx, hp: battle.rival.hp}; }`;
  const calm = () => page.evaluate(() => { const battle = window.__game.game.battle; battle.rest = 99; battle.warning = 0; });
  async function throwIt(walk) {
    await page.evaluate(() => { const battle = window.__game.game.battle; battle.rebuild = 0; battle.held = null; battle.flying = null; });
    await calm();
    await tap(page, '#grab');
    let rows = await page.evaluate(`window.__sample(${pick}, 2, (world, battle) => battle.held?.age > 1.2)`);
    const lifted = rows.find(row => row.held && row.y < -row.half - 2);
    const towerX = await page.evaluate(() => window.__game.game.battle.towerX ?? 450);
    if (walk) await page.evaluate(walk => { const battle = window.__game.game.battle; battle.pointer = 99; battle.direction = walk; }, walk);
    await page.waitForTimeout(200);
    await tap(page, '#grab');
    rows = await page.evaluate(`window.__sample(${pick}, 2.5, (world, battle) => !battle.flying && !battle.held && battle.rebuild === 0 && !battle.debris)`);
    await page.evaluate(() => { window.__game.game.battle.pointer = null; });
    const release = rows.find(row => row.flying);
    return { gapWhenLifted: lifted ? Math.round(towerX - lifted.px) : null, releaseDelay: release ? +release.time.toFixed(2) : null,
      speed: release ? Math.round(release.vx) : null, hit: rows.at(-1).hp < rows[0].hp };
  }
  out.standing = await throwIt(0);
  await page.evaluate(() => Object.assign(window.__game.game.battle.player, { x: 230 }));
  out.walkingForward = await throwIt(1);
  await page.evaluate(() => Object.assign(window.__game.game.battle.player, { x: 330 }));
  out.walkingBack = await throwIt(-1);
  await context.close();
  return out;
}

try {
  for (const device of ['iPad (gen 7) landscape', 'iPad (gen 7)']) {
    const key = device.includes('landscape') ? 'landscape' : 'portrait';
    results[key] = { freePlay: await freePlay(device), battle: await battle(device) };
  }
} finally {
  await browser.close();
  server?.close();
}
await mkdir('screenshots', { recursive: true });
await writeFile(`screenshots/probe-${label}.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
