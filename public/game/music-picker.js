// Battle music picked on this device.
//
// The 🎵 button opens the iPad file picker. The chosen audio file is kept in
// this browser's IndexedDB, so it survives reloads but is never uploaded or
// shipped with the game. The 🔊/🔇 button mutes it. battle.js starts and stops
// the music; this file only chooses the track and owns the two buttons.

import { setTrack, setMuted, musicState, sfx } from '../engine/engine.js';

const DB = 'christians-game';
const STORE = 'music';
const KEY = 'battle';

function store(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = work(open.result.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    };
  });
}

/** Wires the 🎵 picker and 🔊 mute button, and restores a track saved earlier. */
export async function setupMusicPicker() {
  const input = document.querySelector('#music-file');
  const mute = document.querySelector('#mute');

  function show() {
    const { hasTrack, muted } = musicState();
    mute.hidden = !hasTrack;
    mute.textContent = muted ? '🔇' : '🔊';
    mute.setAttribute('aria-pressed', muted);
  }

  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    sfx.ding();
    setTrack(file);
    show();
    await store('readwrite', s => s.put(file, KEY)).catch(error => console.warn('music not saved', error));
  });
  mute.addEventListener('pointerdown', () => {
    setMuted(!musicState().muted);
    show();
  });

  show();
  const saved = await store('readonly', s => s.get(KEY)).catch(() => null);
  if (saved && !musicState().hasTrack) setTrack(saved);
  show();
}
