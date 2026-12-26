import { runGame, burst, ctx, screen, shake, sfx, on, setupOffline } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { drawCity, drawTower } from './city.js';
import { advanceBlast, drawBlast } from './blast.js';
import { createBattle } from './battle.js';
import { createStudio } from './studio.js';
import { noise } from './noise.js';
import { walking } from './walk.js';
import { lift, updateThrow, drawThrow, planted, brace, reach, advancePieces } from './throw.js';
import { setupBattleMusic } from './battle-music.js';
import { keyboard } from './keyboard.js';
import { createPause } from './pause.js';

const types = ['lava', 'ice', 'dragon', 'space', 'robot', 'classic'];
const controls = document.querySelector('#controls');
const grab = document.querySelector('#grab');
const spiral = document.querySelector('#spiral');
const world = { type: 'space', color: 'space', spikes: 'blade', time: 0 };
const battle = createBattle(types, towerAt, world);
const studio = createStudio(world);
const walk = walking(controls, world);
const keys = keyboard(() => {
  if (battle.active && !battle.paused) holdKeys();
});
// Pausing lets go of held walk fingers and keys, so nobody keeps walking after the break.
const pause = createPause(battle, () => { keys.clear(); battle.release(); battle.step = 0; });

function rebuild() {
  walk.clear();
  Object.assign(world, {
    position: 510, facing: 1, stride: 0, step: 0, attack: 0, pointer: null,
    held: null, flying: null, impact: null, blast: null, reaching: null, queued: false, grabGap: null, pieces: [], velocity: 0, freeze: 0,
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
  if (world.held) return throwHeld();
  // A second tap while walking over to a tower throws it as soon as it is lifted.
  if (world.reaching) { world.queued = true; return; }
  // Only towers the hands can really touch get lifted. Farther ones: the monster walks over to them;
  // ones behind: it turns around first. Forgiving, but nothing slides through the body.
  const ahead = tower => (tower.position - world.position) * world.facing;
  const standing = world.towers.filter(tower => !tower.gone);
  let closest = standing.filter(tower => ahead(tower) > -30 && ahead(tower) < reach + 360).sort((a, b) => ahead(a) - ahead(b))[0];
  if (!closest) {
    closest = standing.filter(tower => ahead(tower) <= -30 && ahead(tower) > -reach - 360).sort((a, b) => ahead(b) - ahead(a))[0];
    if (closest) world.facing = -world.facing;
  }
  if (!closest) {
    const remaining = standing.sort((first, second) => Math.abs(first.position - world.position) - Math.abs(second.position - world.position))[0];
    const hint = controls.querySelector(remaining ? `[data-walk="${Math.sign(remaining.position - world.position)}"]` : '#reset');
    const box = hint.getBoundingClientRect();
    burst(box.x + box.width / 2, box.y + box.height / 2, {count: 10, speed: 2});
    return;
  }
  if (ahead(closest) > reach) {
    world.reaching = closest;
    return;
  }
  grabTower(closest);
}

function throwHeld() {
  world.flying = {...world.held, direction: world.facing, windup: 0, progress: 0, released: false};
  world.held = null;
  grab.textContent = '✋';
}

function grabTower(closest) {
  world.reaching = null;
  world.grabGap = (closest.position - world.position) * world.facing;
  closest.gone = true;
  world.held = lift(closest, world.facing);
  grab.textContent = '💨';
  if (world.queued) throwHeld();
  world.queued = false;
}

function press(event) {
  const button = event.target.closest('button');
  if (!button || battle.paused) return;
  const breathes = button === spiral && !(battle.active ? battle.blast || battle.result : world.blast);
  if (!breathes) sfx.boop();
  if (button.id === 'mute') return; // battle-music.js handles it
  if (button.id === 'pause') return pause.pause();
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
    else smash(world.position + world.facing * 105, 145);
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
  pause.sync();
  if (controls.hidden || battle.paused) return; // paused: the whole fight stands still
  holdKeys();
  if (battle.active) return battle.update(seconds);
  world.time += seconds;
  if (world.freeze > 0) { world.freeze -= seconds; return; }
  const before = world.position;
  advancePieces(world, seconds);
  if (world.reaching) {
    const target = world.reaching;
    const gap = (target.position - world.position) * world.facing;
    if (target.gone || world.pointer !== null || world.held || world.flying) world.reaching = null, world.queued = false;
    else if (gap <= reach - 25) grabTower(target);
    else {
      world.position = Math.min(4490, Math.max(190, world.position + world.facing * Math.min(gap - reach + 25, 330 * seconds)));
      world.stride += seconds * 12;
    }
  }
  world.attack = Math.max(0, world.attack - seconds);
  const blast = world.blast;
  advanceBlast(world, seconds, beam => smash(world.position + world.facing * beam.distance / 2, beam.distance / 2 + 1, null, 'boom'));
  if (!blast && !planted(world) && (world.pointer !== null || world.step > 0)) {
    world.position = Math.min(4490, Math.max(190, world.position + world.facing * 220 * seconds));
    world.stride += seconds * 9;
    world.step -= seconds;
  } else if (!world.reaching) world.stride = 0;
  world.velocity = (world.position - before) / Math.max(seconds, .001);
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

setupBattleMusic();
// Saves the game for offline play; a new deployment only reloads on the untouched monster maker.
setupOffline({ badge: document.querySelector('#offline'), idle: () => controls.hidden });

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
