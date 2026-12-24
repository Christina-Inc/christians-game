import { ctx } from '../engine/engine.js';
import { drawTower } from './city.js';

const sideways = Math.PI / 2;
const carryHeight = 276;
const ease = value => value * value * (3 - 2 * value);

export function lift(tower) {
  const center = ((9 + tower.index * 5 % 7) * 11 + 23) / 2;
  return {tower, center, x: tower.position, y: -center, angle: 0, lift: 0};
}

export function updateThrow(world, seconds, smash) {
  if (world.impact) {
    world.impact.age += seconds;
    if (world.impact.age >= .55) world.impact = null;
  }
  const item = world.held || world.flying;
  if (!item) return;
  if (item.lift < 1 || world.held) {
    item.lift = Math.min(1, item.lift + seconds / .38);
    const raised = ease(item.lift);
    item.x = item.tower.position + (world.position - item.tower.position) * raised;
    item.y = -item.center - (carryHeight - item.center) * raised - 28 * Math.sin(Math.PI * raised);
    item.angle = sideways * raised;
    return;
  }
  if (!item.released) {
    item.windup = Math.min(1, item.windup + seconds / .32);
    const pull = ease(Math.min(1, item.windup / .6));
    const push = Math.max(0, (item.windup - .6) / .4) ** 2;
    item.x = world.position + item.direction * (132 * push - 48 * pull);
    item.y = -carryHeight + 15 * pull - 36 * push;
    item.angle = sideways - item.direction * .26 * (pull - push);
    if (item.windup === 1) {
      item.released = true;
      item.start = item.x;
      item.startY = item.y;
      item.target = Math.max(85, Math.min(4595, world.position + item.direction * 300));
    }
    return;
  }
  item.progress = Math.min(1, item.progress + seconds / .72);
  const progress = item.progress;
  item.x = item.start + (item.target - item.start) * progress;
  item.y = item.startY * (1 - progress) - 41 * progress - 520 * progress * (1 - progress);
  item.angle = sideways + item.direction * Math.PI * 2 * progress;
  if (progress === 1) {
    world.impact = {x: item.x, age: 0};
    world.flying = null;
    smash(item.x, 175);
  }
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
