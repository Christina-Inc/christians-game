import { ctx } from '../engine/engine.js';
import { palettes } from './monster.js';
import { drawTower } from './city.js';

const mix = (from, to, amount) => from + (to - from) * amount;
export function ease(value) {
  const unit = Math.min(1, Math.max(0, value));
  return unit * unit * (3 - 2 * unit);
}
const height = tower => (9 + tower.index * 5 % 7) * 11 + 23;
const gravity = 1050;

export function pickup(tower) {
  tower.gone = true;
  const half = height(tower) / 2;
  return { tower, half, x: tower.position, y: -half, angle: 0, age: 0, wind: 0, queued: false };
}

// Hands reach a tower this far in front of the middle of the body.
export const reach = 170;

// `velocity` is how fast the monster is really moving; it rides along into the throw.
export function advanceGrip(scene, dt, position, facing, opponent, velocity = 0) {
  const item = scene.held;
  if (!item) return;
  item.age += dt;
  const lift = ease((item.age - .2) / .35);
  if (item.queued && lift === 1) item.wind += dt;
  const pull = ease(item.wind / .14);
  const drive = Math.max(0, (item.wind - .14) / .1);
  const push = Math.min(1, drive ** 2);
  const pitch = facing * (.36 + .74 * pull - .8 * push);
  const carry = 116 - 51 * pull + 79 * push;
  const sway = Math.sin(item.age * 5) * 3 * (1 - pull);
  const desired = mix(item.tower.position, position + facing * carry, lift);
  item.x += Math.max(-900 * dt, Math.min(900 * dt, desired - item.x));
  item.y = mix(-item.half, -126 + sway - 49 * pull + 15 * push, lift) - 14 * Math.sin(lift * Math.PI);
  item.angle += Math.max(-10 * dt, Math.min(10 * dt, pitch * lift - item.angle));
  if (push < 1 || Math.abs(desired - item.x) > 1) return;
  const range = opponent ? Math.max(75, opponent.x - position - 200) : 245;
  item.vx = facing * Math.max(340, range * 1.65) + velocity;
  item.vy = opponent ? -Math.min(195, range * .7) : -210;
  item.spin = -facing * 5.8;
  scene.flying = item;
  scene.held = null;
  scene.follow = .38;
}

function overlaps(item, x, y, width, depth) {
  const cosine = Math.cos(item.angle), sine = Math.sin(item.angle);
  const dx = x - item.x, dy = y - item.y;
  const horizontal = Math.abs(cosine), vertical = Math.abs(sine);
  return Math.abs(dx) <= width + 41 * horizontal + item.half * vertical &&
    Math.abs(dy) <= depth + 41 * vertical + item.half * horizontal &&
    Math.abs(dx * cosine + dy * sine) <= 41 + width * horizontal + depth * vertical &&
    Math.abs(dy * cosine - dx * sine) <= item.half + depth * horizontal + width * vertical;
}

export function advanceFlight(scene, dt, opponent, impact, miss) {
  scene.follow = Math.max(0, scene.follow - dt);
  if (scene.debris && (scene.debris.age += dt) > .55) scene.debris = null;
  const item = scene.flying;
  if (!item) return;
  const steps = Math.ceil(dt * 120);
  const step = dt / steps;
  for (let index = 0; index < steps; index++) {
    item.vy += gravity * step;
    item.x += item.vx * step;
    item.y += item.vy * step;
    item.angle += item.spin * step;
    const contact = opponent ? overlaps(item, opponent.x - 6, -115, 57, 77) :
      scene.towers.find(tower => !tower.gone && overlaps(item, tower.position, -height(tower) / 2, 41, height(tower) / 2));
    if (!contact && !overlaps(item, item.x, 60, 150, 60)) continue;
    scene.debris = { ...item, age: 0, miss: !contact && !!opponent };
    scene.flying = null;
    if (contact || !opponent) impact(contact?.position ?? item.x, item);
    else miss?.(item);
    return;
  }
}

export function pose(scene, position, facing, strike = 0, recoil = 0, brace = 0) {
  const item = scene?.held;
  const reach = item ? ease(item.age / .2) : 0;
  const bend = item ? reach * (1 - ease((item.age - .22) / .3)) : 0;
  const pull = item ? ease(item.wind / .14) : 0;
  const push = item ? ease((item.wind - .14) / .1) : 0;
  const follow = ease((scene?.follow || 0) / .38);
  const lean = bend * .37 - pull * .18 + push * .42 + follow * .24 + strike * .34 - recoil * .32 - brace * .14;
  const squash = 1 - bend * .23 - pull * .07 + push * .07 - recoil * .09 - brace * .06;
  const shoulder = 31 + 135 * lean;
  const arm = 67 + 90 * strike + 51 * follow - brace * 32;
  const wrist = item ? (item.x - position) * facing - 27 * Math.cos(item.angle) : arm;
  const wristY = item ? item.y - 27 * Math.sin(item.angle) * facing : -99 - strike * 24 - follow * 40;
  return { lean, squash, shoulder, x: mix(arm, wrist, reach), y: mix(-99 - strike * 24 - follow * 40, wristY, reach), grip: reach };
}

export function drawArm(body, type) {
  const [shade, rock, edge, , core] = palettes[type];
  const { shoulder, x, y, grip } = body;
  const top = -135 * body.squash;
  const elbowX = mix(shoulder, x, .46) - 13;
  const elbowY = (top + y) / 2 + Math.max(5, 34 - Math.abs(x - shoulder) * .23);
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  const armor = ctx.createLinearGradient(0, top - 12, 0, elbowY + 23);
  armor.addColorStop(0, edge);
  armor.addColorStop(.48, rock);
  armor.addColorStop(1, shade);
  for (const [color, width] of [['#100e20', 34], [armor, 28], [rock, 17]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(shoulder, top);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.strokeStyle = core;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(shoulder - 4, top - 6);
  ctx.lineTo(elbowX - 6, elbowY - 4);
  ctx.lineTo(elbowX + 5, elbowY - 9);
  ctx.lineTo(x - 3, y - 6);
  ctx.stroke();
  ctx.translate(x, y);
  ctx.rotate(-.2 * grip);
  for (let finger = -1; finger <= 1; finger++) {
    ctx.save();
    ctx.translate(0, finger * 9);
    ctx.rotate(finger * .16);
    ctx.fillStyle = edge;
    ctx.strokeStyle = '#100e20';
    const claw = new Path2D('M-6 -5 Q14 -10 22 4 L6 2 Q-5 8 -6 -5Z');
    ctx.fill(claw);
    ctx.stroke(claw);
    ctx.restore();
  }
  ctx.restore();
}

export function drawLoad(scene) {
  const item = scene.held || scene.flying || scene.debris;
  if (!item) return;
  const age = item === scene.debris ? item.age : 0;
  ctx.save();
  ctx.fillStyle = '#100e205c';
  ctx.beginPath();
  ctx.ellipse(item.x, 0, 49, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (age && age < .4) {
    // A miss puffs dust where it hits the street; a hit flashes a star where it touched.
    ctx.save();
    ctx.globalAlpha = 1 - age / .4;
    ctx.translate(item.x, item.miss ? -10 : item.y);
    ctx.fillStyle = item.miss ? '#b9b3d0' : '#fff5a2';
    ctx.beginPath();
    if (item.miss) {
      for (let puff = -3; puff <= 3; puff++) ctx.arc(puff * (18 + 90 * age), -4 * (3 - Math.abs(puff)) * age * 10, 16 + 40 * age, 0, Math.PI * 2);
    } else {
      for (let point = 0; point < 16; point++) {
        const radius = (point % 2 ? 22 : 70) * (.6 + age * 2.5);
        ctx.lineTo(Math.cos(point * Math.PI / 8) * radius, Math.sin(point * Math.PI / 8) * radius);
      }
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  ctx.translate(0, item.half);
  if (age < .065) drawTower(ctx, item.tower.index);
  else {
    ctx.globalAlpha = 1 - age / .55;
    for (let index = 0; index < 22; index++) {
      ctx.save();
      ctx.translate(Math.cos(index * 7) * age * 240, -item.half + Math.sin(index * 7) * age * 180);
      ctx.rotate(index + age * 8);
      ctx.fillStyle = ['#ffd67c', '#4b5988', '#83eaff', '#24243e'][index % 4];
      ctx.fillRect(-8, -6, 16, 12);
      ctx.restore();
    }
  }
  ctx.restore();
}
