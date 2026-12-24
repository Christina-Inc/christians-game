// Screen: a full-screen canvas sized for the iPad's display.
//
// The canvas is resized on rotation and drawn at the device's pixel density,
// but every coordinate you use is in CSS pixels. `unit` is a size that scales
// with the screen (one eighth of the shorter side), so things look the same
// on every iPad in portrait or landscape.

const canvas = document.getElementById("game");

/** The 2D drawing context. Draw on this every frame. */
export const ctx = canvas.getContext("2d");

/** Current screen size in CSS pixels, plus `unit`, a screen-relative size. */
export const screen = { width: 0, height: 0, unit: 0 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  screen.width = window.innerWidth;
  screen.height = window.innerHeight;
  screen.unit = Math.min(screen.width, screen.height) / 8;
  canvas.width = Math.round(screen.width * dpr);
  canvas.height = Math.round(screen.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resize();
window.addEventListener("resize", resize);

/** The canvas element, for adding your own listeners if you need them. */
export { canvas };
