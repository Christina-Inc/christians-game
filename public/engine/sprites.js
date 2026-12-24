// Sprites: draw characters and objects as emoji or as pictures.
//
// Emoji look great on iPad and need no files. To use a drawing, put the image
// in public/art/ and draw it by file name, e.g. drawSprite("dino.png", ...).
// Anything ending in .png, .jpg or .webp is treated as a file in public/art/.

import { ctx } from "./screen.js";

const images = new Map();

function image(file) {
  if (!images.has(file)) {
    const img = new Image();
    img.src = new URL(`../art/${file}`, import.meta.url).href;
    images.set(file, img);
  }
  return images.get(file);
}

/** Starts loading picture files early so they're ready when first drawn. */
export function preload(...files) {
  files.forEach(image);
}

/**
 * Draws `what` (an emoji like "🦖" or a file name like "dino.png") centred at
 * (x, y), `size` pixels tall. Options: rotation (radians), alpha (0–1), flip.
 */
export function drawSprite(what, x, y, size, { rotation = 0, alpha = 1, flip = false } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rotation) ctx.rotate(rotation);
  if (flip) ctx.scale(-1, 1);
  if (/\.(png|jpe?g|webp|gif|svg)$/i.test(what)) {
    const img = image(what);
    if (img.complete && img.naturalWidth) {
      const w = (size * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, -w / 2, -size / 2, w, size);
    }
  } else {
    ctx.font = `${Math.round(size)}px "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(what, 0, size * 0.05);
  }
  ctx.restore();
}

/** Draws big, outlined text: for scores, level names, "YOU WIN!". Keep it short. */
export function drawText(text, x, y, size, { color = "#fff", outline = "#000", align = "center" } = {}) {
  ctx.save();
  ctx.font = `bold ${Math.round(size)}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineWidth = size / 8;
  ctx.strokeStyle = outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}
