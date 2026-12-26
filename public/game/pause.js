// Battle pause: the ⏸ button in the top row freezes the fight exactly where it
// is (health, attacks, flying towers, walking, timers) and pauses the music
// without rewinding it. One big ▶ in the middle carries on.
//
// While paused the game's update() is skipped, so nothing in the battle moves
// or counts down. Held walk fingers and keys are let go, so nobody keeps
// walking after the break. Mute is never touched.

import { pauseMusic, playMusic, sfx } from '../engine/engine.js';

/** `letGo()` drops held walk fingers and keys. */
export function createPause(battle, letGo) {
  const button = document.querySelector('#pause');
  const overlay = document.querySelector('#paused');
  const resume = document.querySelector('#resume');
  battle.paused = false;

  function show(paused) {
    battle.paused = paused;
    overlay.hidden = !paused;
    button.setAttribute('aria-pressed', paused);
  }

  function pause() {
    if (!battle.active || battle.paused) return;
    letGo();
    show(true);
    pauseMusic();
    resume.focus({ preventScroll: true });
  }

  function carryOn() {
    if (!battle.paused) return;
    show(false);
    sfx.ding();
    if (battle.active) playMusic(); // picks up where it paused; never a second copy
  }

  // pointerup, like the Play button: the finger that pressed ⏸ can't land on ▶.
  resume.addEventListener('pointerup', carryOn);
  // A tap on the dim screen (not on ▶) gives a boop and a wiggle pointing at ▶.
  overlay.addEventListener('pointerdown', event => {
    event.preventDefault();
    if (event.target.closest('#resume')) return;
    sfx.boop();
    resume.classList.remove('nudge');
    void resume.offsetWidth; // restart the wiggle
    resume.classList.add('nudge');
  });

  return {
    pause,
    resume: carryOn,
    /** Called every frame: ⏸ only shows in Battle, and leaving Battle ends a pause. */
    sync() {
      button.hidden = !battle.active;
      if (!battle.active && battle.paused) show(false);
    }
  };
}
