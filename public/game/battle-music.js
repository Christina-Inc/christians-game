// Battle music: the song in public/music/battle.wav plays, looping, during
// battles. battle.js starts and stops it; this file loads the track and owns
// the 🔊/🔇 mute button, which only appears when the song is there.
//
// The recording is not in git (see .gitignore): it is copied into
// public/music/ before serving or deploying. Without it the game is silent
// in battles and nothing breaks.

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
  mute.hidden = !(await setTrack(BATTLE_TRACK));
}
