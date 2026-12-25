// Battle music: the song in public/music/battle.wav plays, looping, during
// battles. battle.js starts and stops it; this file loads the track and owns
// the 🔊/🔇 mute button, which only appears when the song is there.
//
// The track ships with the game (used with permission). Nothing is fetched at
// load; the song streams from the first Battle tap. If it fails to load,
// battles are silent and the mute button hides itself.

import { setTrack, setMuted, musicState } from '../engine/engine.js';

export const BATTLE_TRACK = 'music/battle.wav';

/** Loads the battle track and wires the mute button. */
export async function setupBattleMusic() {
  const mute = document.querySelector('#mute');
  const show = () => {
    const { muted } = musicState();
    mute.textContent = muted ? '🔇' : '🔊';
    mute.setAttribute('aria-pressed', muted);
  };
  mute.addEventListener('pointerdown', () => {
    setMuted(!musicState().muted);
    show();
  });
  show();
  mute.hidden = false;
  if (!(await setTrack(BATTLE_TRACK))) mute.hidden = true;
}
