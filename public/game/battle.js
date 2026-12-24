import { ctx, screen, burst, shake, drawText, playMusic, stopMusic } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { drawBlast } from './blast.js';
import { drawCity } from './city.js';

const names = { space: 'Purple', ice: 'Ice', dragon: 'Dragon', robot: 'Robot', classic: 'Classic', lava: 'Lava' };
const windup = 1.65;

function arena() {
  const scale = Math.min(screen.width / 900, screen.height / 660);
  const width = screen.width / scale;
  const height = screen.height / scale;
  return { scale, width, height, ground: height * .71, left: (width - 900) / 2 };
}

function fighter(type, x) {
  return { type, x, hp: 10, stride: 0, attack: 0, hurt: 0 };
}

export function createBattle(types, towerAt) {
  const health = document.querySelector('#health');
  const again = document.querySelector('#again');
  const grab = document.querySelector('#grab');
  const spiral = document.querySelector('#spiral');
  const battle = { active: false, start, leave, press, release, update, draw };
  let player, rival, freeControls;

  function mode(active) {
    battle.active = active;
    health.hidden = !active;
    again.hidden = true;
    document.querySelector('#battle').setAttribute('aria-pressed', active);
    document.querySelector('#free').setAttribute('aria-pressed', !active);
    document.querySelector('#reset').setAttribute('aria-label', active ? 'Restart battle' : 'Rebuild city');
  }

  function start(type, opponent = 'ice') {
    if (!battle.active) freeControls = { grab: grab.textContent, spiral: spiral.hidden };
    mode(true);
    playMusic(); // no-op while already playing, so rematches never stack tracks
    player = fighter(type, 230);
    rival = fighter(type === opponent ? types[(types.indexOf(type) + 1) % types.length] : opponent, 670);
    Object.assign(battle, { player, rival, time: 0, pointer: null, step: 0, result: null,
      warning: 0, rest: .65, held: false, flight: null, blast: null, rebuild: 0 });
    spiral.hidden = type !== 'space';
    grab.textContent = '✋';
    health.querySelector('strong').textContent = `YOU · ${names[type]}`;
    health.querySelector('div:last-child strong').textContent = names[rival.type];
    for (const meter of health.querySelectorAll('meter')) meter.value = 10;
  }

  function leave() {
    if (!battle.active) return;
    mode(false);
    stopMusic();
    grab.textContent = freeControls.grab;
    spiral.hidden = freeControls.spiral;
  }

  function release(pointer = battle.pointer) {
    if (battle.pointer === pointer) battle.pointer = null;
  }

  function hit(target, damage) {
    target.hp = Math.max(0, target.hp - damage);
    target.hurt = .32;
    const { scale, left, ground } = arena();
    burst((left + target.x) * scale, (ground - 120) * scale, { what: '💥', count: 6 });
    shake(.13);
    health.querySelectorAll('meter')[target === player ? 0 : 1].value = target.hp;
    if (target === rival) {
      battle.warning = 0;
      battle.rest = .5;
      rival.x = Math.min(710, rival.x + 45);
    } else player.x = Math.max(190, player.x - 50);
    if (target.hp) return;
    battle.result = target === rival ? 'win' : 'loss';
    battle.blast = battle.flight = null;
    battle.held = false;
    again.textContent = target === rival ? '🏆 You win!  ↻ Again' : '😵 Try again  ↻';
    again.hidden = false;
  }

  function press(button, pointer) {
    const next = type => types[(types.indexOf(type) + 1) % types.length];
    if (button === again) return start(player.type, next(rival.type));
    if (button.id === 'reset') return start(player.type, rival.type);
    if (button.id === 'change') return start(next(player.type), rival.type);
    if (battle.result) return;
    if (button.dataset.walk) {
      button.setPointerCapture(pointer);
      battle.pointer = pointer;
      battle.direction = Number(button.dataset.walk);
      battle.step = .2;
    } else if (button === spiral && !battle.blast) {
      battle.blast = { age: 0 };
    } else if (button === grab && !battle.flight && !battle.rebuild) {
      if (battle.held) battle.flight = { start: player.x, progress: 0 };
      battle.held = !battle.held;
      grab.textContent = battle.held ? '💨' : '✋';
    } else if (button.id === 'smash' && !player.attack) {
      player.attack = .42;
      if (rival.x - player.x <= 360) hit(rival, 2);
    }
  }

  function update(dt) {
    battle.time += dt;
    for (const monster of [player, rival]) {
      monster.attack = Math.max(0, monster.attack - dt);
      monster.hurt = Math.max(0, monster.hurt - dt);
      monster.stride = 0;
    }
    if (battle.result) return;
    if (battle.pointer !== null || battle.step > 0) {
      player.x = Math.max(190, Math.min(rival.x - 235, player.x + battle.direction * 220 * dt));
      player.stride = battle.time * 9;
      battle.step -= dt;
    }
    battle.rebuild = Math.max(0, battle.rebuild - dt);
    const { flight, blast } = battle;
    if (flight && (flight.progress += dt / .75) >= 1) {
      battle.flight = null;
      battle.rebuild = .45;
      hit(rival, 3);
    }
    if (battle.result) return;
    if (blast) {
      blast.age += dt;
      if (!blast.hit && blast.age >= 1) {
        blast.hit = true;
        hit(rival, 3);
      }
      if (blast.age >= 1.45) battle.blast = null;
    }
    if (battle.result) return;
    battle.rest -= dt;
    if (battle.rest > 0) return;
    const gap = rival.x - player.x;
    if (battle.warning > 0) {
      battle.warning = Math.max(0, battle.warning - dt);
      if (!battle.warning) {
        rival.attack = .45;
        battle.rest = 1.7;
        if (gap < 315) hit(player, 2);
      }
    } else if (gap > 260) {
      rival.x -= dt * 105;
      rival.stride = battle.time * 7;
    } else battle.warning = windup;
  }

  function draw() {
    const { scale, width, height, left, ground } = arena();
    ctx.scale(scale, scale);
    drawCity(ctx, width, height, ground, 0, battle.time);
    ctx.translate(left, ground);
    const { flight, blast, warning, time } = battle;
    if (!battle.held && !flight && !battle.rebuild) towerAt({ index: 0 }, 450, 0);
    for (const monster of [player, rival]) {
      const facing = monster === player ? 1 : -1;
      ctx.save();
      ctx.translate(monster.x + facing * (monster.attack * 120 - monster.hurt * 80), 0);
      ctx.scale(facing, monster.hp ? 1 : .52);
      if (monster.type === 'dragon') ctx.scale(.8, .8);
      if (monster === rival && warning) ctx.rotate(.16 * (1 - warning / windup));
      if (monster.hurt > .18) ctx.globalAlpha = .6;
      drawMonster(ctx, monster.type, time, monster.stride, monster === player && blast ? 1 : monster.attack / .45);
      ctx.restore();
      if (!monster.hp) drawText('💫', monster.x, -170, 65);
    }
    if (warning) drawText('⚠️', rival.x + 58, -264, 62 + 7 * Math.sin(time * 10));
    ctx.save();
    ctx.scale(.7, .7);
    if (battle.held) towerAt({ index: 0 }, (player.x + 113) / .7, -207 / .7);
    if (flight) {
      const { start, progress } = flight;
      towerAt({ index: 0 }, (start + 113 + (rival.x - start - 113) * progress) / .7,
        (-207 + 112 * progress - 57 * Math.sin(Math.PI * progress)) / .7, progress * Math.PI * 2);
    }
    ctx.restore();
    if (blast) {
      ctx.translate(player.x, 0);
      drawBlast(ctx, { age: blast.age, distance: rival.x - player.x });
    }
  }

  return battle;
}
