import { ctx } from '../engine/engine.js';
import { drawTower } from './city.js';

const sideways = Math.PI / 2;
const ease = value => value * value * (3 - 2 * value);
const mix = (from, to, amount) => from + (to - from) * amount;

export function lift(tower, facing) {
  const center = ((9 + tower.index * 5 % 7) * 11 + 23) / 2;
  return {tower, center, x: tower.position, y: -center, angle: 0, lift: 0, side: facing, reach: 0, lean: 0, squat: 0};
}

export function planted(world) {
  const item = world.held || world.flying;
  return item && (item.lift < .36 || (item.windup > .48 && !item.released));
}

export function updateThrow(world, seconds, smash) {
  if (world.impact) {
    world.impact.age += seconds;
    if (world.impact.age >= .55) world.impact = null;
  }
  const item = world.held || world.flying;
  if (!item) return;
  if (item.lift < 1 || world.held) {
    item.lift = Math.min(1, item.lift + seconds / .46);
    item.reach = ease(Math.min(1, item.lift / .32));
    const raised = ease(Math.max(0, (item.lift - .36) / .64));
    const side = item.direction ?? world.facing;
    item.side += Math.sign(side - item.side) * Math.min(Math.abs(side - item.side), seconds * 11);
    const weight = Math.sin(world.stride) ** 2;
    item.x = mix(item.tower.position, world.position + item.side * 116, raised);
    item.y = mix(-item.center, -112 + weight * 5, raised) - 12 * Math.sin(Math.PI * raised);
    item.angle = -.16 * item.side * raised;
    item.squat = item.reach * (.21 - .15 * raised);
    item.lean = mix(Math.max(-.25, Math.min(.25, (item.tower.position - world.position) / 420)), -.07 * item.side, raised) * item.reach;
    item.carryX = item.x - world.position;
    item.carryY = item.y;
    item.carryAngle = item.angle;
    return;
  }
  if (!item.released) {
    item.windup = Math.min(1, item.windup + seconds / .32);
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
      item.target = Math.max(85, Math.min(4595, world.position + item.direction * 350));
    }
    return;
  }
  item.progress = Math.min(1, item.progress + seconds / .61);
  const progress = item.progress;
  item.x = item.start + (item.target - item.start) * progress;
  item.y = mix(item.startY, -41, progress) - 620 * progress * (1 - progress);
  item.angle = item.direction * mix(.27, sideways, progress);
  item.reach = 1 - ease(Math.min(1, progress * 2));
  item.lean = item.direction * item.reach * (.27 + .08 * Math.sin(progress * Math.PI * 4));
  item.squat = item.reach * .09 * Math.sin(Math.min(1, progress * 2) * Math.PI);
  if (progress === 1) {
    world.impact = {x: item.x, age: 0};
    world.flying = null;
    smash(item.x, 175);
  }
}

export function brace(world) {
  const item = world.held || world.flying;
  if (item) ctx.transform(1, 0, -item.lean, 1 - item.squat, 0, 0);
}

function grip(world, item) {
  const side = item.direction ?? world.facing;
  const shoulder = world.position + side * 23 + 119 * item.lean;
  const top = -119 * (1 - item.squat);
  const palm = mix(shoulder + side * 14, item.released ? world.position + side * 162 : item.x - 21 * item.side, item.reach);
  const height = mix(top + 38, item.released ? -170 + item.progress * 145 : item.y + 13, item.reach);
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
  if (!world.impact) return;
  const progress = world.impact.age / .55;
  ctx.save();
  ctx.translate(world.impact.x, -5);
  ctx.globalAlpha = 1 - progress ** 2;
  ctx.strokeStyle = '#fff5a2';
  ctx.lineWidth = 12 * (1 - progress);
  ctx.beginPath();
  ctx.ellipse(0, 0, 40 + 125 * progress, 6 + 17 * progress, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let index = 0; index < 18; index++) {
    const side = index % 2 ? 1 : -1;
    const height = 45 + index * 47 % 90;
    ctx.save();
    ctx.translate(side * (12 + (65 + index * 31 % 105) * progress), -4 * height * progress * (1 - progress));
    ctx.rotate(index + side * progress * 6);
    ctx.fillStyle = ['#ffb445', '#39365d', '#fff391', '#718ac8'][index % 4];
    ctx.fillRect(-8, -6, 16, 12);
    ctx.restore();
  }
  ctx.restore();
}
