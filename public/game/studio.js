import { ctx, screen, sfx, unlock } from '../engine/engine.js';
import { drawMonster } from './monster.js';
import { drawCity } from './city.js';

const forms = [
  ['space', 'Purple', '#ac58ff'], ['lava', 'Lava', '#ff5725'],
  ['classic', 'Green', '#76dc49'], ['ice', 'Ice', '#54dcff'],
  ['dragon', 'Dragon', '#ffbc25'], ['robot', 'Robot', '#a4b4cd']
];
const spikes = {
  blade: 'M8 54 Q9 35 2 23 Q22 26 28 42 L21 8 Q46 21 49 44 L50 25 Q66 34 68 54Z',
  crystal: 'M9 54 L1 22 15 29 12 12 26 23 34 3 43 25 56 13 54 32 69 26 60 54Z',
  bolt: 'M22 55 L2 27 18 32 6 3 42 24 30 22 61 55Z'
};

function portrait(canvas, look) {
  const brush = canvas.getContext('2d');
  brush.clearRect(0, 0, 240, 240);
  brush.save();
  const dragon = look.type === 'dragon';
  brush.translate(dragon ? 115 : 142, dragon ? 230 : 212);
  const scale = dragon ? .59 : .75;
  brush.scale(scale, scale);
  drawMonster(brush, look, 0, 0, 0);
  brush.restore();
}

export function createStudio(world) {
  const creator = document.querySelector('#creator');
  const tray = document.querySelector('#tray');
  let changed = -Infinity;
  let customColor = false;
  let customSpikes = false;

  function choice(group, key, value, label) {
    const button = document.createElement('button');
    button.setAttribute('aria-label', label);
    button.dataset[key] = value;
    document.querySelector(group).append(button);
    button.addEventListener('pointerup', () => {
      unlock();
      sfx.boop();
      world[key] = value;
      if (key === 'color') customColor = true;
      if (key === 'spikes') customSpikes = true;
      if (!customColor) world.color = world.type;
      if (!customSpikes) world.spikes = world.type === 'ice' ? 'crystal' : 'blade';
      changed = performance.now();
      highlight();
    });
    return button;
  }

  function highlight() {
    for (const key of ['type', 'color', 'spikes']) {
      for (const button of tray.querySelectorAll(`[data-${key}]`)) {
        button.setAttribute('aria-pressed', button.dataset[key] === world[key]);
      }
    }
  }

  for (const [type, name, tint] of forms) {
    const form = choice('#forms', 'type', type, name);
    form.style.setProperty('--tint', tint);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 240;
    portrait(canvas, {type});
    form.append(canvas);
    choice('#colors', 'color', type, `${name} color`).style.setProperty('--tint', tint);
  }
  for (const [name, path] of Object.entries(spikes)) {
    const button = choice('#spikes', 'spikes', name, `${name} spikes`);
    button.innerHTML = `<svg viewBox="0 0 70 60" aria-hidden="true"><path d="${path}" fill="#abefff" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  highlight();

  function draw() {
    const time = performance.now();
    const height = tray.getBoundingClientRect().top;
    const width = screen.width;
    const ground = height * .89;
    const zoom = height / 480;
    ctx.save();
    ctx.scale(zoom, zoom);
    drawCity(ctx, width / zoom, 480, ground / zoom, 0, time / 1000);
    ctx.restore();
    const dragon = world.type === 'dragon';
    const scale = Math.min(width / 435, height / (dragon ? 455 : 335));
    const pop = Math.max(0, 1 - (time - changed) / 370);
    ctx.save();
    ctx.translate(width / 2, ground);
    ctx.beginPath();
    ctx.ellipse(0, 0, 127 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#160c32cc';
    ctx.fill();
    ctx.strokeStyle = '#9dfaff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.scale(scale, scale);
    ctx.translate(dragon ? 0 : 24, -12 * Math.sin(pop * Math.PI));
    drawMonster(ctx, world, time / 1000, 0, pop * .45);
    ctx.restore();
  }

  return {
    draw, play: document.querySelector('#play'),
    open() { creator.hidden = false; },
    close() {
      portrait(document.querySelector('#change canvas'), world);
      creator.hidden = true;
    }
  };
}
