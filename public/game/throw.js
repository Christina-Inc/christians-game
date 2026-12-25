import { ctx, tone } from '../engine/engine.js';
import { drawTower } from './city.js';

const gravity = 1050;
const throwSpeed = 420;
// Hands touch a tower this far in front of the monster's middle.
export const reach = 175;
const ease = value => value * value * (3 - 2 * value);
const mix = (from, to, amount) => from + (to - from) * amount;

export function lift(tower, facing) {
  const center = ((9 + tower.index * 5 % 7) * 11 + 23) / 2;
  return {tower, center, x: tower.position, y: -center, angle: 0, lift: 0, side: facing, reach: 0, lean: 0, squat: 0, drag: 0};
}

// Feet stay put only while the hands close on the tower; walking keeps going through a throw.
export function planted(world) {
  const item = world.held || world.flying;
  return item && item.lift < .36;
}

// A tower box (half width 41) tilted by `angle`, against an upright box.
function overlaps(item, x, y, width, depth) {
  const cosine = Math.cos(item.angle), sine = Math.sin(item.angle);
  const dx = x - item.x, dy = y - item.y;
  return Math.abs(dx * cosine + dy * sine) <= 41 + width * Math.abs(cosine) + depth * Math.abs(sine) &&
    Math.abs(dy * cosine - dx * sine) <= item.center + depth * Math.abs(cosine) + width * Math.abs(sine) &&
    Math.abs(dx) <= width + 41 * Math.abs(cosine) + item.center * Math.abs(sine) &&
    Math.abs(dy) <= depth + 41 * Math.abs(sine) + item.center * Math.abs(cosine);
}

const towerHeight = tower => (9 + tower.index * 5 % 7) * 11 + 23;

function crumble(world, item, hit) {
  const pieces = world.pieces ??= [];
  for (let index = 0; index < 18; index++) {
    const spread = (index / 17 - .5) * 2;
    pieces.push({
      x: item.x + spread * 30, y: item.y + (index % 5 - 2) * item.center / 3,
      vx: hit ? item.vx * (.25 + .35 * Math.random()) + spread * 140 : spread * 260 + item.vx * .15,
      vy: hit ? -260 - 320 * Math.random() : -90 - 200 * Math.random(),
      angle: index, spin: (Math.random() - .5) * 14, age: 0, color: ['#ffb445', '#39365d', '#fff391', '#718ac8'][index % 4]
    });
  }
}

export function updateThrow(world, seconds, smash) {
  if (world.impact) {
    world.impact.age += seconds;
    if (world.impact.age >= .55) world.impact = null;
  }
  const item = world.held || world.flying;
  if (!item) return;
  if (item.lift < 1 || world.held) {
    item.lift = Math.min(1, item.lift + seconds / .4);
    item.reach = ease(Math.min(1, item.lift / .32));
    const raised = ease(Math.max(0, (item.lift - .36) / .64));
    const side = item.direction ?? world.facing;
    item.side += Math.sign(side - item.side) * Math.min(Math.abs(side - item.side), seconds * 6.5);
    // Turning around swings the tower up over the head instead of through the body.
    const overhead = 1 - item.side ** 6;
    const weight = Math.sin(world.stride) ** 2;
    item.drag += ((world.velocity || 0) / 220 * .14 - item.drag) * Math.min(1, seconds * 8);
    item.x = mix(item.tower.position, world.position + item.side * 116, raised);
    item.y = mix(-item.center, mix(-112 + weight * 5, -245 - item.center, overhead), raised) - 12 * Math.sin(Math.PI * raised);
    item.angle = (-.16 * item.side + .5 * item.side * overhead - item.drag) * raised;
    item.squat = item.reach * (.21 - .15 * raised);
    item.lean = mix(Math.max(-.25, Math.min(.25, (item.tower.position - world.position) / 420)), -.07 * item.side, raised) * item.reach;
    item.carryX = item.x - world.position;
    item.carryY = item.y;
    item.carryAngle = item.angle;
    return;
  }
  if (!item.released) {
    item.windup = Math.min(1, item.windup + seconds / .2);
    const pull = ease(Math.min(1, item.windup / .6));
    const push = Math.max(0, (item.windup - .6) / .4) ** 2;
    item.x = world.position + mix(item.carryX, 61 * item.direction, pull) + item.direction * 102 * push;
    item.y = mix(item.carryY, -106, pull) - 75 * push;
    item.angle = mix(item.carryAngle, -.58 * item.direction, pull) + .85 * item.direction * push;
    item.lean = item.direction * (-.07 - .18 * pull + .52 * push);
    item.squat = .06 + .12 * pull - .18 * push;
    if (item.windup === 1) {
      item.released = true;
      item.start = item.x;
      item.startY = item.y;
      // Real throw: the arm's push plus however fast the monster is walking.
      item.vx = item.direction * throwSpeed + (world.velocity || 0);
      item.vy = -200;
      item.spin = item.direction * 4.5;
      world.lastThrow = {x: item.x, vx: item.vx};
    }
    return;
  }
  item.progress = Math.min(1, item.progress + seconds / .5);
  item.reach = 1 - ease(Math.min(1, item.progress * 2));
  item.lean = item.direction * item.reach * (.27 + .08 * Math.sin(item.progress * Math.PI * 4));
  item.squat = item.reach * .09 * Math.sin(Math.min(1, item.progress * 2) * Math.PI);
  const steps = Math.ceil(seconds * 120);
  for (let index = 0; index < steps; index++) {
    const step = seconds / steps;
    item.vy += gravity * step;
    item.x += item.vx * step;
    item.y += item.vy * step;
    item.angle += item.spin * step;
    const target = world.towers.find(tower => !tower.gone && overlaps(item, tower.position, -towerHeight(tower) / 2, 41, towerHeight(tower) / 2));
    const bottom = item.y + 41 * Math.abs(Math.sin(item.angle)) + item.center * Math.abs(Math.cos(item.angle));
    const offscreen = item.x < 40 || item.x > 4640;
    if (!target && bottom < 0 && !offscreen) continue;
    world.flying = null;
    crumble(world, item, !!target);
    if (target) {
      // Contact: only the tower it really touched breaks, and the game freezes a blink so you feel it.
      world.impact = {x: (item.x + target.position) / 2, y: item.y, age: 0, hit: true};
      world.freeze = .07;
      smash(target.position, 1);
      tone(140, 0, .22, {type: 'square', slideTo: 60, volume: .12});
    } else {
      // Miss: it thumps into the street and crumbles in a dust cloud.
      world.impact = {x: item.x, y: -5, age: 0, hit: false};
      tone(95, 0, .3, {type: 'sine', slideTo: 42, volume: .25});
      tone(220, .05, .18, {type: 'triangle', slideTo: 110, volume: .06});
    }
    return;
  }
}

export function advancePieces(world, seconds) {
  if (!world.pieces) return;
  for (const piece of world.pieces) {
    piece.age += seconds;
    piece.vy += gravity * seconds;
    piece.x += piece.vx * seconds;
    piece.y = Math.min(-5, piece.y + piece.vy * seconds);
    if (piece.y === -5) { piece.vx *= .8; piece.vy *= -.3; piece.spin *= .7; }
    piece.angle += piece.spin * seconds;
  }
  world.pieces = world.pieces.filter(piece => piece.age < 1.1);
}

export function brace(world) {
  const item = world.held || world.flying;
  if (item) ctx.transform(1, 0, -item.lean, 1 - item.squat, 0, 0);
}

function grip(world, item) {
  const side = item.direction ?? world.facing;
  const shoulder = world.position + side * 23 + 119 * item.lean;
  const top = -119 * (1 - item.squat);
  const palm = mix(shoulder + side * 14, item.released ? world.position + side * 162 : item.x - 21 * item.side * Math.abs(item.side), item.reach);
  const height = mix(top + 38, item.released ? -170 + item.progress * 145 : item.y + 13 + (1 - Math.abs(item.side)) * item.center * .8, item.reach);
  const color = {lava:'#534a61', robot:'#879bb0', dragon:'#d69138', space:'#453574', classic:'#465c59', ice:'#8ad7f5'}[world.type];
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  const elbow = mix(shoulder, palm, .45) - side * 13;
  const bend = mix(top, height, .45) + 31;
  for (const [stroke, width] of [['#100e20',32],[color,26],['#ffffff38',7]]) {
    ctx.beginPath();
    ctx.moveTo(shoulder, top);
    ctx.lineTo(elbow, bend);
    ctx.lineTo(palm, height);
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.translate(palm, height);
  ctx.scale(side, 1);
  for (const offset of [-11,0,11]) {
    ctx.beginPath();
    ctx.moveTo(-7, offset);
    ctx.quadraticCurveTo(9, offset - 10, 23 - Math.abs(offset) / 2, offset + 4);
    ctx.lineTo(1, offset + 6);
    ctx.closePath();
    ctx.fillStyle = '#fff2cf';
    ctx.strokeStyle = '#100e20';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

export function drawThrow(world) {
  const item = world.held || world.flying;
  if (item) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.translate(0, item.center);
    drawTower(ctx, item.tower.index);
    ctx.restore();
    if (item.reach > 0) grip(world, item);
  }
  for (const piece of world.pieces || []) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1.1 - piece.age) * 4);
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.angle);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-8, -6, 16, 12);
    ctx.restore();
  }
  if (!world.impact) return;
  const progress = world.impact.age / .55;
  ctx.save();
  ctx.globalAlpha = 1 - progress ** 2;
  if (world.impact.hit) {
    // Bright star flash right where the two towers touched.
    ctx.translate(world.impact.x, world.impact.y);
    ctx.rotate(progress);
    ctx.fillStyle = '#fff5a2';
    ctx.beginPath();
    for (let point = 0; point < 16; point++) {
      const radius = (point % 2 ? 22 : 70) * (.6 + progress);
      ctx.lineTo(Math.cos(point * Math.PI / 8) * radius, Math.sin(point * Math.PI / 8) * radius);
    }
    ctx.fill();
  } else {
    // Dust cloud rolling out along the street.
    ctx.translate(world.impact.x, -5);
    ctx.fillStyle = '#b9b3d0';
    for (let puff = -3; puff <= 3; puff++) {
      ctx.beginPath();
      ctx.arc(puff * (18 + 40 * progress), -12 - 10 * progress * (3 - Math.abs(puff)), 16 + 18 * progress, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
