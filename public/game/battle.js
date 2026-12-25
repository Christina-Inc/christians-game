import { ctx, screen, burst, shake, drawText, playMusic, stopMusic } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { advanceBlast, drawBlast } from './blast.js';
import { drawCity } from './city.js';
import { noise } from './noise.js';
import { advanceFlight, advanceGrip, drawArm, drawLoad, ease, pickup, pose, reach } from './motion.js';

const names = { space: 'Purple', ice: 'Ice', dragon: 'Dragon', robot: 'Robot', classic: 'Classic', lava: 'Lava' };
const windup = 1.4;

function arena() {
  const scale = Math.min(screen.width / 900, screen.height / 660);
  const width = screen.width / scale;
  const height = screen.height / scale;
  return { scale, width, height, ground: height * .71, left: (width - 900) / 2 };
}

function fighter(type, x) {
  return { type, x, hp: 10, stride: 0, attack: 0, hurt: 0, velocity: 0 };
}

export function createBattle(types, towerAt, look) {
  const health = document.querySelector('#health');
  const again = document.querySelector('#again');
  const grab = document.querySelector('#grab');
  const spiral = document.querySelector('#spiral');
  const reset = document.querySelector('#reset');
  const back = document.querySelector('[data-walk="-1"]');
  function offerGuard(show) {
    back.textContent = show ? '🛡️' : '◀︎';
    back.setAttribute('aria-label', show ? 'Block and step back' : 'Walk left');
  }
  let confirmReset;
  function cancelReset() {
    clearTimeout(confirmReset);
    confirmReset = null;
    reset.textContent = '↻';
  }
  const battle = { active: false, start, leave, press, release, update, draw };
  let player, rival, freeControls;

  function mode(active) {
    offerGuard(false);
    cancelReset();
    battle.active = active;
    health.hidden = !active;
    again.hidden = true;
    document.querySelector('#battle').setAttribute('aria-pressed', active);
    document.querySelector('#free').setAttribute('aria-pressed', !active);
    document.querySelector('#reset').setAttribute('aria-label', active ? 'Restart battle' : 'Rebuild city');
  }

  function start(type, opponent = 'ice') {
    if (!battle.active) freeControls = { grab: grab.textContent };
    mode(true);
    playMusic(); // no-op while already playing, so rematches never stack tracks
    player = fighter(type, 230);
    Object.assign(player, { color: look.color, spikes: look.spikes });
    rival = fighter(type === opponent ? types[(types.indexOf(type) + 1) % types.length] : opponent, 670);
    Object.assign(battle, { player, rival, time: 0, pointer: null, step: 0, result: null,
      warning: 0, guarding: false, lastPunch: -Infinity, rest: .35,
      held: null, flying: null, blast: null, rebuild: 0, follow: 0, debris: null,
      reaching: false, queued: false, freeze: 0, speed: 0, towerX: 370, grabGap: null });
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
  }

  function release(pointer = battle.pointer) {
    if (battle.pointer === pointer) battle.pointer = null;
  }

  function hit(target, damage, how) {
    noise[how === 'punch' && target === player ? 'ouch' : how]();
    if (target === rival) {
      const punch = how === 'punch';
      if (punch && battle.time - battle.lastPunch < 1) damage = 1;
      battle.lastPunch = punch ? battle.time : -Infinity;
    }
    target.hp = Math.max(0, target.hp - damage);
    target.hurt = .55;
    target.velocity = target === player ? -260 : 260;
    const { scale, left, ground } = arena();
    burst((left + target.x + (target === player ? 55 : -55)) * scale, (ground - 120) * scale, { what: '✨', count: 4 });
    shake(.13);
    health.querySelectorAll('meter')[target === player ? 0 : 1].value = target.hp;
    if (target.hp) return;
    battle.result = target === rival ? 'win' : 'loss';
    battle.warning = 0;
    battle.guarding = false;
    offerGuard(false);
    battle.blast = battle.flying = null;
    battle.held = null;
    again.textContent = target === rival ? '🏆 You win!  ↻ Again' : '😵 Try again  ↻';
    again.hidden = false;
  }

  function lift() {
    battle.reaching = false;
    battle.grabGap = battle.towerX - player.x;
    battle.held = pickup({ position: battle.towerX, index: 0 });
    battle.held.queued = battle.queued;
    battle.queued = false;
  }

  function press(button, pointer) {
    const next = type => types[(types.indexOf(type) + 1) % types.length];
    if (button === again) return start(player.type, battle.result === 'loss' ? rival.type : next(rival.type));
    if (button === reset) {
      if (confirmReset) return start(player.type, rival.type);
      reset.textContent = '↻?';
      confirmReset = setTimeout(cancelReset, 1800);
      return;
    }
    if (confirmReset) cancelReset();
    if (battle.result) return;
    if (button.dataset.walk) {
      if (button === back && (battle.warning || rival.attack > .32)) battle.guarding = true;
      battle.pointer = pointer;
      battle.direction = Number(button.dataset.walk);
      battle.step = .2;
    } else if (button === spiral && !battle.blast) {
      battle.blast = { age: 0 };
      noise.breath();
    } else if (button === grab && !battle.flying && !battle.rebuild) {
      if (battle.held) battle.held.queued = true;
      // A second tap while walking over to the tower throws it as soon as it is lifted.
      else if (battle.reaching) battle.queued = true;
      // The tower is only lifted once the hands can touch it: walk over first if it is too far.
      else if (battle.towerX - player.x > reach || battle.towerX - player.x < 40) battle.reaching = true;
      else lift();
      grab.textContent = battle.held && !battle.held.queued ? '💨' : '✋';
    } else if (button.id === 'smash' && !player.attack) {
      if (battle.held) {
        battle.held.queued = true;
        grab.textContent = '✋';
      } else player.attack = .55;
    }
  }

  function update(dt) {
    const { warning, flying } = battle;
    advance(dt);
    if (!warning && battle.warning && !battle.result) noise.growl();
    if (!flying && battle.flying) noise.throw();
  }

  function advance(dt) {
    battle.time += dt;
    if (battle.freeze > 0) { battle.freeze -= dt; return; }
    const before = player.x;
    for (const monster of [player, rival]) {
      monster.x = Math.max(190, Math.min(710, monster.x + monster.velocity * dt));
      monster.velocity *= Math.exp(-6 * dt);
      if (battle.result) monster.attack = Math.max(0, monster.attack - dt);
      monster.hurt = Math.max(0, monster.hurt - dt);
      monster.stride = 0;
    }
    if (battle.result) return;
    if (battle.pointer !== null || battle.step > 0) {
      player.x = Math.max(190, Math.min(rival.x - 235, player.x + battle.direction * 220 * dt));
      player.stride = battle.time * 9;
      battle.step -= dt;
    }
    if (battle.reaching) {
      const gap = battle.towerX - player.x - 140;
      const forward = Math.min(rival.x - 235, player.x + Math.sign(gap) * Math.min(Math.abs(gap), 330 * dt));
      if (battle.pointer !== null || battle.held) battle.reaching = battle.queued = false;
      // Hands touch it: lift (and throw right away if a second tap is waiting).
      else if (Math.abs(gap) < 20 || (forward === player.x && battle.towerX - player.x <= reach)) {
        lift();
        grab.textContent = battle.held.queued ? '✋' : '💨';
      } else if (forward === player.x) battle.reaching = battle.queued = false;
      else {
        player.x = Math.max(190, forward);
        player.stride = battle.time * 12 * Math.sign(gap);
      }
    }
    battle.speed = (player.x - before) / Math.max(dt, .001);
    battle.rebuild = Math.max(0, battle.rebuild - dt);
    // A new tower pops up right in front of you after each throw.
    if (battle.flying) battle.towerX = Math.min(rival.x - 80, player.x + 140);
    // The rival's body shoves a standing tower back, so it always stays where your hands can reach it.
    else if (!battle.held) battle.towerX = Math.min(battle.towerX, rival.x - 80);
    advanceFlight(battle, dt, rival, (x, item) => {
      battle.rebuild = .65;
      battle.freeze = .07;
      hit(rival, 3, 'crash');
      // Faster throws knock the rival back harder.
      rival.velocity = 120 + Math.abs(item.vx) * .45;
    }, () => {
      battle.rebuild = .65;
      shake(.08);
      noise.thump();
    });
    if (!battle.result) advanceGrip(battle, dt, player.x, 1, rival, battle.speed);
    for (const attacker of [player, rival]) {
      if (!attacker.attack || battle.result) continue;
      const previous = attacker.attack;
      attacker.attack = Math.max(0, previous - dt);
      const gap = rival.x - player.x;
      if (previous > .32 && gap > 235) {
        const step = Math.min(gap - 235, (attacker === player ? 560 : 435) * dt);
        attacker.x += attacker === player ? step : -step;
        attacker.stride = battle.time * 12;
      }
      if (previous > .32 && attacker.attack <= .32) {
        const reaches = rival.x - player.x <= 244;
        if (attacker === player) {
          if (reaches) hit(rival, 2, 'punch');
          else noise.miss();
        } else {
          if (battle.guarding && reaches) {
            rival.velocity = 260;
            noise.thump();
          } else if (reaches) hit(player, player.hp > 4 ? 3 : 2, 'punch');
          else noise.miss();
          if (player.hp <= 4) battle.rest = 1.65;
          battle.guarding = false;
          offerGuard(false);
        }
      }
    }
    if (battle.result) return;
    advanceBlast(battle, dt, () => hit(rival, 3, 'boom'));
    if (battle.result) return;
    battle.rest -= dt;
    if (battle.rest > 0) return;
    const gap = rival.x - player.x;
    if (!battle.warning) {
      battle.warning = windup;
      offerGuard(true);
    }
    if (gap > 240 && battle.warning > .45) {
      rival.x -= Math.min(gap - 240, dt * 285);
      rival.stride = battle.time * 7;
    }
    battle.warning = Math.max(0, battle.warning - dt);
    if (!battle.warning) {
      rival.attack = .55;
      battle.rest = .9;
    }
  }

  function draw() {
    const { scale, width, height, left, ground } = arena();
    ctx.scale(scale, scale);
    drawCity(ctx, width, height, ground, 0, battle.time);
    ctx.translate(left, ground);
    const { flying, blast, warning, time } = battle;
    if (!battle.held && !flying && battle.rebuild < .22) {
      ctx.save();
      ctx.scale(1, ease((.22 - battle.rebuild) / .22));
      towerAt({ index: 0 }, battle.towerX, 0);
      ctx.restore();
    }
    let mouth;
    for (const monster of [player, rival]) {
      const facing = monster === player ? 1 : -1;
      ctx.save();
      const strike = ease((.55 - monster.attack) / .23) * ease(monster.attack / .32);
      const recoil = Math.sin(Math.PI * (monster.hurt / .55) ** 3);
      const brace = monster !== rival ? 0 : warning ? 1 - warning / windup : ease((monster.attack - .32) / .23);
      const body = pose(monster === player ? battle : null, monster.x, facing, strike, recoil, brace);
      ctx.translate(monster.x, 0);
      ctx.scale(facing, monster.hp ? 1 : .52 + .48 * ease(monster.hurt / .55));
      ctx.save();
      ctx.transform(1, 0, -body.lean, body.squash, 0, 0);
      if (monster.type === 'dragon') ctx.scale(.8, .8);
      const origin = drawMonster(ctx, monster, time, monster.stride, monster === player && blast ? 1 : strike);
      if (monster === player) mouth = origin;
      ctx.restore();
      if (monster === player) {
        ctx.save();
        ctx.translate(-monster.x, 0);
        drawLoad(battle);
        ctx.restore();
      }
      drawArm(body, monster.color || monster.type);
      ctx.restore();
      if (!monster.hp) drawText('💫', monster.x, -170, 65);
    }
    if (warning) drawText('⚠️', rival.x + 58, -264, 62 + 7 * Math.sin(time * 10));
    if (blast) {
      ctx.save();
      ctx.translate(player.x, 0);
      drawBlast(ctx, { age: blast.age, distance: rival.x - player.x }, mouth);
      ctx.restore();
    }
    if (battle.guarding) drawText('🛡️', player.x + 91, -119, 84);
  }

  return battle;
}
