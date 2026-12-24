// Input: touch, made simple for little fingers.
//
// Register handlers for taps and drags. Coordinates are CSS pixels on the
// canvas. Mouse clicks work too, so games can be tried on a laptop.

import { canvas } from "./screen.js";

const handlers = { tap: [], dragStart: [], drag: [], dragEnd: [] };

/**
 * Calls `fn(event)` for touch events of the given kind:
 * - "tap": a finger touched down ({x, y})
 * - "dragStart", "drag", "dragEnd": a finger moved while down ({x, y, dx, dy, id})
 * Returns a function that removes the handler.
 */
export function on(kind, fn) {
  handlers[kind].push(fn);
  return () => handlers[kind].splice(handlers[kind].indexOf(fn), 1);
}

/** Whether `point` is within `radius` of (x, y). Use a generous radius: kids miss. */
export function near(point, x, y, radius) {
  return Math.hypot(point.x - x, point.y - y) <= radius;
}

const fingers = new Map();
const emit = (kind, e) => handlers[kind].forEach((fn) => fn(e));

canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  emit("tap", { x: e.clientX, y: e.clientY, id: e.pointerId });
  emit("dragStart", { x: e.clientX, y: e.clientY, dx: 0, dy: 0, id: e.pointerId });
});
canvas.addEventListener("pointermove", (e) => {
  const last = fingers.get(e.pointerId);
  if (!last) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  emit("drag", { x: e.clientX, y: e.clientY, dx: e.clientX - last.x, dy: e.clientY - last.y, id: e.pointerId });
});
for (const type of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(type, (e) => {
    if (!fingers.delete(e.pointerId)) return;
    emit("dragEnd", { x: e.clientX, y: e.clientY, dx: 0, dy: 0, id: e.pointerId });
  });
}

// iPad Safari: block the long-press menu and pinch-zoom gestures.
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("contextmenu", (e) => e.preventDefault());
