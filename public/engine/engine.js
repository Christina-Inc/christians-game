// Engine: the one entry point a game needs.
//
// A game is an object with optional functions:
//   start()            called once, after the Play tap (sound works from here)
//   update(dt)         called every frame with seconds since the last frame
//   draw()             called every frame; draw with ctx / drawSprite / drawText
//
// runGame(game) shows the start screen, unlocks sound on the Play tap, then
// runs the loop. Everything else (screen, input, sound, music, sprites,
// effects, offline saving) is re-exported here so a game imports from one place.

import { ctx, screen } from "./screen.js";
import { unlock, warmSounds } from "./sound.js";
import { drawEffects, shakeOffset } from "./effects.js";

export { ctx, screen } from "./screen.js";
export { on, near } from "./input.js";
export { unlock, tone, tune, sfx, play, loadSounds, warmSounds, effectsVolume } from "./sound.js";
export { setTrack, playMusic, stopMusic, pauseMusic, setMuted, musicState } from "./music.js";
export { drawSprite, drawText, preload } from "./sprites.js";
export { burst, shake } from "./effects.js";
export { setupOffline, offlineState } from "./offline.js";

/** Shows a full-screen overlay with one big button; calls `onTap` when pressed. */
export function showButton(label, onTap, { color = "#1f9d55", emoji = "" } = {}) {
  const overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.innerHTML = `${emoji ? `<div class="big-emoji" aria-hidden="true">${emoji}</div>` : ""}<button class="big-button" type="button"></button>`;
  const button = overlay.querySelector("button");
  button.textContent = label;
  button.setAttribute("aria-label", label);
  button.style.background = color;
  button.addEventListener("pointerup", () => {
    overlay.remove();
    onTap();
  });
  document.body.append(overlay);
  return overlay;
}

/** Fills the screen with a top-to-bottom gradient. Handy first line of draw(). */
export function background(top, bottom = top) {
  const g = ctx.createLinearGradient(0, 0, 0, screen.height);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(-20, -20, screen.width + 40, screen.height + 40);
}

/** Starts the game: start screen, then the update/draw loop. */
export function runGame(game) {
  window.__game = { running: false, game };
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (window.__game.running) game.update?.(dt);
    const s = shakeOffset();
    ctx.save();
    ctx.translate(s.x, s.y);
    game.draw?.();
    drawEffects(dt);
    ctx.restore();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const start = () => {
    unlock();
    warmSounds();
    window.__game.running = true;
    game.start?.();
  };
  if (game.startButton) {
    game.startButton.addEventListener('pointerup', start, { once: true });
  } else showButton("▶", start);
}
