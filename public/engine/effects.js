// Effects: sparkles, bursts and screen shakes, so every tap feels good.
//
// Call burst() when something happens, and drawEffects(dt) once per frame
// after drawing the game.

import { ctx, screen } from "./screen.js";
import { drawSprite } from "./sprites.js";

const particles = [];
let shakeUntil = 0;

/** Throws `count` copies of `what` (emoji or picture) outward from (x, y). */
export function burst(x, y, { what = "✨", count = 12, speed = 3, size = 0.35 } = {}) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const v = screen.unit * speed * (0.6 + Math.random() * 0.8);
    particles.push({ what, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.7, size });
  }
}

/** Shakes the whole screen for `seconds`. */
export function shake(seconds = 0.3) {
  shakeUntil = performance.now() + seconds * 1000;
}

/** Offset to apply while shaking; the engine applies it for you. */
export function shakeOffset() {
  if (performance.now() > shakeUntil) return { x: 0, y: 0 };
  const m = screen.unit * 0.08;
  return { x: (Math.random() - 0.5) * m, y: (Math.random() - 0.5) * m };
}

/** Moves and draws all effects. The engine calls this every frame. */
export function drawEffects(dt) {
  for (const p of particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += screen.unit * 4 * dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].age >= particles[i].life) particles.splice(i, 1);
  for (const p of particles) drawSprite(p.what, p.x, p.y, screen.unit * p.size, { alpha: 1 - p.age / p.life });
  ctx.globalAlpha = 1;
}
