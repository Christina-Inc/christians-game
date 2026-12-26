// Keyboard play for computers. Every key just presses one of the big
// on-screen buttons, so the iPad touch game stays exactly the same.
//
//   ← → or A D   walk (hold)          Space  punch 👊
//   E            lift / throw ✋       F      atomic breath ⚡
//   B            ⚔️ Battle             P      🏙️ Free Play
//   R            ↻                     M      🔊 / 🔇 (also on the monster maker)
//   Enter        again / pick          Esc    ✎ change monster
//   H            ⏸ pause in Battle; H or Enter carries on ▶
//
// On the monster maker, arrows move between choices and Enter or Space picks.

import { sfx } from '../engine/engine.js';

const walkKeys = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const buttonKeys = {
  Space: '#smash', KeyE: '#grab', KeyF: '#spiral', KeyR: '#reset', KeyM: '#mute', Escape: '#change', KeyH: '#pause', Pause: '#pause'
};
const launchKeys = { KeyB: '#play', KeyP: '#explore' };
const modeKeys = { KeyB: '#battle', KeyP: '#free' };
const aim = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1]
};

const shown = button => button && !button.closest('[hidden]') && button.getClientRects().length > 0;

/** Presses an on-screen button the same way a finger does, with a little squish. */
function tap(button, type) {
  if (!shown(button)) return false;
  button.classList.add('pressed');
  setTimeout(() => button.classList.remove('pressed'), 120);
  button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'keyboard' }));
  return true;
}

/** Moves keyboard focus to the closest tray button in a direction. */
function move(tray, [dx, dy]) {
  const buttons = [...tray.querySelectorAll('button')].filter(shown);
  const current = buttons.includes(document.activeElement) ? document.activeElement :
    tray.querySelector('#forms [aria-pressed=true]');
  if (current !== document.activeElement) return current.focus();
  const middle = box => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  const from = middle(current.getBoundingClientRect());
  let best, score = Infinity;
  for (const button of buttons) {
    const to = middle(button.getBoundingClientRect());
    const along = (to.x - from.x) * dx + (to.y - from.y) * dy;
    const across = Math.abs((to.x - from.x) * dy) + Math.abs((to.y - from.y) * dx);
    if (along < 5) continue;
    if (along + across * 2 < score) [best, score] = [button, along + across * 2];
  }
  best?.focus();
}

export function keyboard(onWalkPress) {
  const creator = document.querySelector('#creator');
  const tray = document.querySelector('#tray');
  const controls = document.querySelector('#controls');
  const again = document.querySelector('#again');
  const paused = document.querySelector('#paused');
  const held = [];

  function clear() {
    held.length = 0;
    for (const arrow of controls.querySelectorAll('[data-walk]')) arrow.classList.remove('pressed');
  }

  function letGo(code) {
    const index = held.indexOf(code);
    if (index >= 0) held.splice(index, 1);
    const direction = walkKeys[code];
    if (direction && !held.some(key => walkKeys[key] === direction)) {
      controls.querySelector(`[data-walk="${direction}"]`).classList.remove('pressed');
    }
  }

  function makerKey(event) {
    const { code } = event;
    if (launchKeys[code]) return tap(document.querySelector(launchKeys[code]), 'pointerup');
    if (aim[code]) return move(tray, aim[code]);
    const mute = document.querySelector('#creator-mute');
    if (code === 'KeyM') return tap(mute, 'pointerdown');
    if (code === 'Enter' || code === 'Space') {
      const focused = document.activeElement;
      if (focused === mute) return tap(mute, 'pointerdown');
      return tray.contains(focused) && focused.matches('button') && tap(focused, 'pointerup');
    }
    return false;
  }

  function playKey(event) {
    const { code } = event;
    if (walkKeys[code]) {
      if (!held.includes(code)) held.push(code);
      const arrow = controls.querySelector(`[data-walk="${walkKeys[code]}"]`);
      arrow.classList.add('pressed');
      onWalkPress();
      sfx.boop();
      return true;
    }
    if (code === 'Enter') {
      const focused = document.activeElement;
      if (!again.hidden) return tap(again, 'pointerdown');
      return controls.contains(focused) && focused.matches('button:not([data-walk])') && tap(focused, 'pointerdown');
    }
    const selector = buttonKeys[code] || modeKeys[code];
    return selector ? tap(document.querySelector(selector), 'pointerdown') : false;
  }

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    document.documentElement.classList.add('keys');
    const playing = !controls.hidden;
    const known = walkKeys[event.code] || aim[event.code] || buttonKeys[event.code] || launchKeys[event.code] ||
      ['Enter', 'Space'].includes(event.code);
    if (known) event.preventDefault(); // no scrolling, no double press of a focused button
    if (event.repeat) return;
    if (playing && !paused.hidden) {
      // Paused: only ▶ keys work, so nothing else sneaks into the frozen fight.
      if (['KeyH', 'Pause', 'Enter'].includes(event.code)) tap(document.querySelector('#resume'), 'pointerup');
    } else if (playing) {
      // A button clicked with the mouse keeps focus; hand it back to the game.
      if (creator.contains(document.activeElement)) document.activeElement.blur();
      playKey(event);
    } else if (!creator.hidden) makerKey(event);
  });
  window.addEventListener('keyup', event => letGo(event.code));
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);

  return {
    clear,
    /** -1 or 1 while a walk key is held (the newest one wins), otherwise 0. */
    direction: () => walkKeys[held[held.length - 1]] || 0
  };
}
