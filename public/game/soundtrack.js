// Soundtrack: a different passage of the game's music suite for each scene,
// all cut from the one recording the user supplied (used with permission).
//
//   opening    the monster creator (first screen, and ✎ edits)  suite 1:14–1:50
//   free       Free Play                                         suite 2:50–3:26
//   battle     battles, including every rematch                  suite 4:42–5:18
//
// Each file is a 36 s seamless loop. The engine's followMusic() keeps one
// track playing, fades between scenes, and starts on the first tap anywhere.
// This file also owns the two 🔊/🔇 buttons (creator and in-game), which share
// one saved mute setting.

import { followMusic, setMuted, musicState, sfx } from '../engine/engine.js';

export const TRACKS = {
  opening: 'music/opening.wav',
  free: 'music/free-play.wav',
  battle: 'music/battle.wav',
};

// Battle music sits lower so punches, crashes, breath and the rival's growl
// stay on top (Christian: the music drowned out the battle sounds). The
// creator and Free Play keep the default 0.35. Music also dips under every
// recorded effect in the engine.
export const VOLUMES = { [TRACKS.battle]: 0.2 };

/** Plays TRACKS[scene()] and wires the mute buttons. */
export function setupMusic(scene) {
  const buttons = document.querySelectorAll('.mute');
  const show = () => {
    const { muted } = musicState();
    for (const button of buttons) {
      button.textContent = muted ? '🔇' : '🔊';
      button.setAttribute('aria-pressed', muted);
    }
  };
  for (const button of buttons) {
    button.addEventListener('pointerdown', () => {
      if (!button.closest('#controls')) sfx.boop(); // in-game taps already boop
      setMuted(!musicState().muted);
      show();
    });
  }
  show();
  followMusic(() => TRACKS[scene()], VOLUMES);
}
