import { runGame, burst, ctx, screen, shake, sfx, on } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { drawCity, drawTower } from './city.js';
import { advanceBlast, drawBlast } from './blast.js';
import { createBattle } from './battle.js';
import { setupMusicPicker } from './music-picker.js';
import { advanceFlight, advanceGrip, drawArm, drawLoad, pickup, pose } from './motion.js';

const types = ['lava', 'ice', 'dragon', 'space', 'robot', 'classic'];
const controls = document.querySelector('#controls');
const grab = document.querySelector('#grab');
const spiral = document.querySelector('#spiral');
const world = { type: 'lava', time: 0 };
const battle = createBattle(types, towerAt);
let chosen = false;

function rebuild() {
  Object.assign(world, {
    position: 510, facing: 1, stride: 0, step: 0, attack: 0, pointer: null,
    held: null, flying: null, blast: null, follow: 0, debris: null,
    towers: Array.from({length: 19}, (_, index) => ({index, position: 180 + index * 240}))
  });
  grab.textContent = '✋';
}
rebuild();

function view() {
  const scale = screen.unit / (screen.height > screen.width ? 98 : 82);
  const width = screen.width / scale;
  const height = screen.height / scale;
  const anchor = .5 - world.facing * .15;
  const camera = Math.max(0, Math.min(4680 - width, world.position - width * anchor));
  return { scale, width, height, camera, ground: height * .69 };
}

function smash(position, radius) {
  const { scale, camera, ground } = view();
  for (const tower of world.towers) {
    if (!tower.gone && Math.abs(tower.position - position) <= radius) {
      tower.gone = true;
      burst((tower.position - camera) * scale, (ground - 65) * scale, {what:'💥', count: 7});
    }
  }
  shake(.18);
  sfx.boop();
}

function fire() {
  const { width, camera } = view();
  const edge = world.facing > 0 ? camera + width : camera;
  const reach = Math.abs(edge - world.position) - 40;
  let distance = 0;
  for (const tower of world.towers) {
    const ahead = (tower.position - world.position) * world.facing;
    if (!tower.gone && ahead > distance && ahead <= reach) distance = ahead;
  }
  world.blast = { age: 0, distance: distance > 180 ? distance : Math.max(155, reach - 45) };
}

function liftOrThrow() {
  if (world.flying) return;
  if (world.held) {
    world.held.queued = true;
    grab.textContent = '✋';
    return;
  }
  const distance = tower => Math.abs(tower.position - world.position);
  const nearby = world.towers.filter(tower => !tower.gone && distance(tower) < 265);
  nearby.sort((first, second) => distance(first) - distance(second));
  const closest = nearby.find(tower => (tower.position - world.position) * world.facing > 0) || nearby[0];
  if (!closest) return;
  world.held = pickup(closest);
  grab.textContent = '💨';
}

function press(event) {
  const button = event.target.closest('button');
  if (!button) return;
  sfx.boop();
  if (button.id === 'mute') return; // music-picker.js handles it
  if (button.id === 'battle' || button.id === 'free') {
    world.pointer = null;
    world.step = 0;
    if (button.id === 'battle' && !battle.active) battle.start(chosen ? world.type : 'space');
    if (button.id === 'free') battle.leave();
    return;
  }
  if (battle.active) return battle.press(button, event.pointerId);
  if (button.dataset.walk) {
    world.blast = null;
    button.setPointerCapture(event.pointerId);
    world.pointer = event.pointerId;
    world.facing = Number(button.dataset.walk);
    world.step = .18;
  } else if (button.id === 'reset') {
    rebuild();
    burst(screen.width / 2, screen.height / 2);
  } else if (button.id === 'change') {
    chosen = true;
    world.type = types[(types.indexOf(world.type) + 1) % types.length];
    world.blast = null;
    const { scale, camera, ground } = view();
    burst((world.position - camera) * scale, (ground - 100) * scale);
  } else if (button === spiral) {
    if (!world.blast) fire();
  } else {
    world.attack = .4;
    if (button === grab) liftOrThrow();
    else smash(world.position, 240);
  }
}

function update(seconds) {
  if (battle.active) return battle.update(seconds);
  world.time += seconds;
  world.attack = Math.max(0, world.attack - seconds);
  const blast = world.blast;
  advanceBlast(world, seconds, beam => smash(world.position + world.facing * beam.distance / 2, beam.distance / 2 + 1));
  if (!blast && (world.pointer !== null || world.step > 0)) {
    world.position = Math.min(4490, Math.max(190, world.position + world.facing * 220 * seconds));
    world.stride += seconds * 9;
    world.step -= seconds;
  } else world.stride = 0;
  advanceFlight(world, seconds, null, position => smash(position, 175));
  advanceGrip(world, seconds, world.position, world.facing);
}

function towerAt(tower, horizontal, vertical, rotation = 0) {
  ctx.save();
  ctx.translate(horizontal, vertical);
  ctx.rotate(rotation);
  drawTower(ctx, tower.index);
  ctx.restore();
}

function draw() {
  if (battle.active) return battle.draw();
  const { scale, width, height, ground, camera } = view();
  ctx.scale(scale, scale);
  drawCity(ctx, width, height, ground, camera, world.time);
  ctx.translate(-camera, ground);
  for (const tower of world.towers) {
    if (!tower.gone && tower.position > camera - 70 && tower.position < camera + width + 70) {
      towerAt(tower, tower.position, 0);
    }
  }
  const body = pose(world, world.position, world.facing);
  ctx.save();
  ctx.translate(world.position, 0);
  ctx.scale(world.facing, 1);
  ctx.transform(1, 0, -body.lean, body.squash, 0, 0);
  const mouth = drawMonster(ctx, world.type, world.time, world.stride, world.blast ? 1 : world.attack / .4);
  ctx.restore();
  drawLoad(world);
  ctx.translate(world.position, 0);
  ctx.scale(world.facing, 1);
  drawArm(body, world.type);
  if (world.blast) drawBlast(ctx, world.blast, mouth);
}

setupMusicPicker();

runGame({
  world, battle, draw, update,
  start() {
    controls.hidden = false;
    controls.addEventListener('pointerdown', press);
    controls.addEventListener('lostpointercapture', event => {
      battle.release(event.pointerId);
      if (world.pointer === event.pointerId) world.pointer = null;
    });
    window.addEventListener('blur', () => { world.pointer = null; battle.release(); });
    on('tap', point => { burst(point.x, point.y, {count: 4}); sfx.boop(); });
  }
});
