import { runGame, burst, ctx, screen, shake, sfx, on } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { drawCity, drawTower } from './city.js';
import { advanceBlast, drawBlast } from './blast.js';
import { createBattle } from './battle.js';
import { createStudio } from './studio.js';
import { noise } from './noise.js';
import { walking } from './walk.js';
import { lift, updateThrow, drawThrow, planted, brace } from './throw.js';
import { setupMusic } from './soundtrack.js';
import { keyboard } from './keyboard.js';

const types = ['lava', 'ice', 'dragon', 'space', 'robot', 'classic'];
const controls = document.querySelector('#controls');
const grab = document.querySelector('#grab');
const spiral = document.querySelector('#spiral');
const world = { type: 'space', color: 'space', spikes: 'blade', time: 0 };
const battle = createBattle(types, towerAt, world);
const studio = createStudio(world);
const walk = walking(controls, world);
const keys = keyboard();

function rebuild() {
  walk.clear();
  Object.assign(world, {
    position: 510, facing: 1, stride: 0, step: 0, attack: 0, pointer: null,
    held: null, flying: null, impact: null, blast: null,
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

function smash(position, radius, miss = 'miss', hit = 'crash') {
  const { scale, camera, ground } = view();
  let smashed = 0;
  for (const tower of world.towers) {
    if (!tower.gone && Math.abs(tower.position - position) <= radius) {
      tower.gone = true;
      smashed++;
      burst((tower.position - camera) * scale, (ground - 65) * scale, {what:'💥', count: 7});
    }
  }
  shake(.18);
  noise[smashed ? hit : miss]?.();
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
  noise.breath();
}

function liftOrThrow() {
  if (world.flying) return;
  if (world.held) {
    world.flying = {...world.held, direction: world.facing, windup: 0, progress: 0, released: false};
    world.held = null;
    grab.textContent = '✋';
    return;
  }
  const distance = tower => Math.abs(tower.position - world.position);
  const nearby = world.towers.filter(tower => !tower.gone && distance(tower) < 265);
  nearby.sort((first, second) => distance(first) - distance(second));
  const closest = nearby.find(tower => (tower.position - world.position) * world.facing > 0) || nearby[0];
  if (!closest) {
    const remaining = world.towers.filter(tower => !tower.gone).sort((first, second) => distance(first) - distance(second))[0];
    const hint = controls.querySelector(remaining ? `[data-walk="${Math.sign(remaining.position - world.position)}"]` : '#reset');
    const box = hint.getBoundingClientRect();
    burst(box.x + box.width / 2, box.y + box.height / 2, {count: 10, speed: 2});
    return;
  }
  closest.gone = true;
  world.held = lift(closest, world.facing);
  grab.textContent = '💨';
}

function press(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const breathes = button === spiral && !(battle.active ? battle.blast || battle.result : world.blast);
  if (!breathes) sfx.boop();
  if (button.classList.contains('mute')) return; // soundtrack.js handles it
  if (button.id === 'battle' || button.id === 'free') {
    walk.clear();
    if (button.id === 'battle' && !battle.active) battle.start(world.type);
    if (button.id === 'free') battle.leave();
    return;
  }
  if (button.id === 'change') {
    battle.leave();
    rebuild();
    controls.hidden = true;
    return studio.open();
  }
  if (button.dataset.walk) button.setPointerCapture(event.pointerId);
  if (battle.active) return battle.press(button, event.pointerId);
  if (button.dataset.walk) {
    world.blast = null;
    walk.steer(event.pointerId, button);
  } else if (button.id === 'reset') {
    rebuild();
    burst(screen.width / 2, screen.height / 2);
  } else if (button === spiral) {
    if (!world.blast) fire();
  } else {
    world.attack = .4;
    if (button === grab) liftOrThrow();
    else smash(world.position, 240);
  }
}

// Held walk keys steer like a finger on an arrow (pointer 'keys'). Checked
// every frame, so walking carries on across punches, mode switches and rematches.
function holdKeys() {
  const direction = keys.direction();
  const scene = battle.active ? battle : world;
  const heading = battle.active ? battle.direction : world.facing;
  if (scene.pointer === 'keys') {
    if (!direction) return battle.active ? battle.release('keys') : walk.release({pointerId: 'keys', type: 'pointerup'});
    if (direction === heading) return;
  } else if (!direction || scene.pointer !== null || battle.result) return; // a finger is steering
  const arrow = controls.querySelector(`[data-walk="${direction}"]`);
  if (battle.active) return battle.press(arrow, 'keys');
  if (direction !== world.facing) world.blast = null;
  walk.steer('keys', arrow);
}

function update(seconds) {
  if (controls.hidden) return;
  holdKeys();
  if (battle.active) return battle.update(seconds);
  world.time += seconds;
  world.attack = Math.max(0, world.attack - seconds);
  const blast = world.blast;
  advanceBlast(world, seconds, beam => smash(world.position + world.facing * beam.distance / 2, beam.distance / 2 + 1, null, 'boom'));
  if (!blast && !planted(world) && (world.pointer !== null || world.step > 0)) {
    world.position = Math.min(4490, Math.max(190, world.position + world.facing * 220 * seconds));
    world.stride += seconds * 9;
    world.step -= seconds;
  } else world.stride = 0;
  const released = world.flying?.released;
  updateThrow(world, seconds, (position, radius) => smash(position, radius, 'thump'));
  if (!released && world.flying?.released) noise.throw();
}

function towerAt(tower, horizontal, vertical, rotation = 0) {
  ctx.save();
  ctx.translate(horizontal, vertical);
  ctx.rotate(rotation);
  drawTower(ctx, tower.index);
  ctx.restore();
}

function draw() {
  if (controls.hidden) return studio.draw();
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
  ctx.save();
  ctx.translate(world.position, 0);
  brace(world);
  ctx.scale(world.facing, 1);
  const mouth = drawMonster(ctx, world, world.time, world.stride, world.blast ? 1 : world.attack / .4);
  if (world.blast) drawBlast(ctx, world.blast, mouth);
  ctx.restore();
  drawThrow(world);
}

setupMusic(() => !document.querySelector('#creator').hidden ? 'opening' : battle.active ? 'battle' : 'free');

const launch = document.querySelector('#launch');
launch.addEventListener('pointerup', event => {
  if (!event.target.closest('button')) return;
  studio.close();
  controls.hidden = false;
  if (event.target.id === 'play') battle.start(world.type);
});
runGame({
  world, battle, noise, draw, update, startButton: launch,
  start() {
    walk.listen();
    controls.addEventListener('pointerdown', press);
    controls.addEventListener('lostpointercapture', event => {
      battle.release(event.pointerId);
      if (world.pointer === event.pointerId) world.pointer = null;
    });
    window.addEventListener('blur', () => { keys.clear(); world.pointer = null; battle.release(); });
    on('tap', point => { burst(point.x, point.y, {count: 4}); sfx.boop(); });
  }
});
