import { runGame, burst, ctx, screen, shake, sfx, on } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { drawCity, drawTower } from './city.js';
import { drawBlast } from './blast.js';
import { walking } from './walk.js';

const types = ['lava', 'ice', 'dragon', 'space', 'robot', 'classic'];
const controls = document.querySelector('#controls');
const grab = document.querySelector('#grab');
const spiral = document.querySelector('#spiral');
const world = { type: 'lava', time: 0 };
const walk = walking(controls, world);

function rebuild() {
  walk.clear();
  Object.assign(world, {
    position: 510, facing: 1, stride: 0, step: 0, attack: 0, pointer: null,
    held: null, flying: null, blast: null,
    towers: Array.from({length: 19}, (_, index) => ({index, position: 180 + index * 240}))
  });
  grab.textContent = '✋';
}
rebuild();

function view() {
  const scale = screen.unit / (world.type === 'space' && screen.height > screen.width ? 98 : 82);
  const width = screen.width / scale;
  const height = screen.height / scale;
  const anchor = world.type === 'space' ? .5 - world.facing * .15 : .44;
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
    world.flying = {tower: world.held, start: world.position, direction: world.facing, progress: 0};
    world.held = null;
    grab.textContent = '✋';
    return;
  }
  const distance = tower => Math.abs(tower.position - world.position);
  const nearby = world.towers.filter(tower => !tower.gone);
  const closest = nearby.sort((first, second) => distance(first) - distance(second))[0];
  if (!closest || distance(closest) >= 265) {
    const direction = closest && Math.sign(closest.position - world.position);
    const hint = controls.querySelector(closest ? `[data-walk="${direction}"]` : '#reset');
    const box = hint.getBoundingClientRect();
    burst(box.x + box.width / 2, box.y + box.height / 2, {count: 10, speed: 2});
    return;
  }
  closest.gone = true;
  world.held = closest;
  grab.textContent = '💨';
}

function press(event) {
  const button = event.target.closest('button');
  if (!button) return;
  sfx.boop();
  if (button.dataset.walk) {
    world.blast = null;
    button.setPointerCapture(event.pointerId);
    walk.steer(event.pointerId, button);
  } else if (button.id === 'reset') {
    rebuild();
    burst(screen.width / 2, screen.height / 2);
  } else if (button.id === 'change') {
    world.type = types[(types.indexOf(world.type) + 1) % types.length];
    spiral.hidden = world.type !== 'space';
    world.blast = null;
    const { scale, camera, ground } = view();
    burst((world.position - camera) * scale, (ground - 100) * scale);
  } else if (button === spiral) {
    if (!world.blast || world.blast.age >= 1) fire();
  } else {
    world.attack = .4;
    if (button === grab) liftOrThrow();
    else smash(world.position, 240);
  }
}

function update(seconds) {
  world.time += seconds;
  world.attack = Math.max(0, world.attack - seconds);
  const blast = world.blast;
  if (blast) {
    blast.age += seconds;
    if (blast.age >= 1 && !blast.hit) {
      blast.hit = true;
      smash(world.position + world.facing * blast.distance / 2, blast.distance / 2 + 1);
    }
    if (blast.age >= 1.45) world.blast = null;
  }
  if (!blast && (world.pointer !== null || world.step > 0)) {
    world.position = Math.min(4490, Math.max(190, world.position + world.facing * 220 * seconds));
    world.stride += seconds * 9;
    world.step -= seconds;
  } else world.stride = 0;
  const flight = world.flying;
  if (flight) {
    flight.progress += seconds / .75;
    if (flight.progress >= 1) {
      smash(flight.start + flight.direction * 300, 175);
      world.flying = null;
    }
  }
}

function towerAt(tower, horizontal, vertical, rotation = 0) {
  ctx.save();
  ctx.translate(horizontal, vertical);
  ctx.rotate(rotation);
  drawTower(ctx, tower.index);
  ctx.restore();
}

function draw() {
  const { scale, width, height, ground, camera } = view();
  ctx.scale(scale, scale);
  drawCity(ctx, width, height, ground, camera, world.time);
  ctx.translate(-camera, ground);
  for (const tower of world.towers) {
    if (!tower.gone && tower.position > camera - 70 && tower.position < camera + width + 70) {
      towerAt(tower, tower.position, 0);
    }
  }
  const flight = world.flying;
  if (flight) {
    const progress = flight.progress;
    towerAt(flight.tower, flight.start + flight.direction * 300 * progress,
      -245 * (1 - progress) - 100 * Math.sin(Math.PI * progress), flight.direction * Math.PI * 2 * progress);
  }
  ctx.translate(world.position, 0);
  ctx.scale(world.facing, 1);
  if (world.held) towerAt(world.held, 0, -245);
  drawMonster(ctx, world.type, world.time, world.stride, world.blast ? 1 : world.attack / .4);
  if (world.blast) drawBlast(ctx, world.blast);
}

runGame({
  world, draw, update,
  start() {
    controls.hidden = false;
    controls.addEventListener('pointerdown', press);
    walk.listen();
    on('tap', point => { burst(point.x, point.y, {count: 4}); sfx.boop(); });
  }
});
