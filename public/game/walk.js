export function walking(controls, world) {
  const held = new Map();
  const arrows = controls.querySelectorAll('[data-walk]');

  function activate(pointer) {
    world.pointer = pointer;
    const active = held.get(pointer);
    for (const arrow of arrows) arrow.style.outline = arrow === active ? '5px solid #ffeb67' : '';
    if (!active) return;
    const direction = Number(active.dataset.walk);
    if (direction !== world.facing) world.blast = null;
    world.facing = direction;
  }

  function steer(pointer, arrow) {
    held.delete(pointer);
    held.set(pointer, arrow);
    activate(pointer);
    world.step = .18;
  }

  function release(event) {
    if (!held.delete(event.pointerId) || world.pointer !== event.pointerId) return;
    activate([...held.keys()].pop() ?? null);
    if (event.type !== 'pointerup' || held.size) world.step = 0;
  }

  function clear() {
    held.clear();
    activate(null);
    world.step = 0;
  }

  function listen() {
    controls.addEventListener('pointermove', event => {
      const previous = held.get(event.pointerId);
      if (!previous) return;
      const arrow = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-walk]');
      if (arrow && arrow !== previous) steer(event.pointerId, arrow);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      controls.addEventListener(type, release);
    }
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
  }

  return { steer, release, clear, listen };
}
