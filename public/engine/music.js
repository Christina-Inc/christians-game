// Music: one looping background track streamed from a file URL. There is only
// ever one track element, so starting music again can never stack a second
// copy on top.
//
//   setTrack(src)   use this audio file URL; resolves true once it can play, false if missing
//   playMusic()     start looping; does nothing if already playing or no track
//   stopMusic()     stop and rewind
//   pauseMusic()    stop but keep the place; playMusic() carries on from there
//   setMuted(bool)  silence music without stopping it; remembered on this device
//
// iPad Safari only starts media from a tap. If play() is refused, the music
// retries on the next tap anywhere, so callers never handle that themselves.
// Volume goes through the shared Web Audio context once unlock() has run.

import { audioContext, unlock } from "./sound.js";

const VOLUME = 0.35; // under the sfx, which are short and loud
const MUTE_KEY = "music-muted";

const element = new Audio();
element.loop = true;
element.preload = "none"; // nothing downloads until the first play, so game load never waits
element.setAttribute("playsinline", "");

let url = null;
let wanted = false; // a caller asked for music and has not stopped it
let gain = null; // Web Audio gain, because iPad Safari ignores element.volume
let starts = 0; // times playback actually began (for tests)
let muted = localStorage.getItem(MUTE_KEY) === "1";

let loaded = false; // the track has played before, so an error later is a hiccup, not a missing file
let retried = false;

element.addEventListener("play", () => { starts += 1; }); // paused -> playing only
element.addEventListener("loadedmetadata", () => { loaded = true; });
element.addEventListener("playing", () => { retried = false; });

// Lost the file part way through (a network hiccup, or the offline copy taking
// over mid-song): load it again and carry on from the same place, once.
element.addEventListener("error", () => {
  if (!loaded || !url || retried) return;
  retried = true;
  const time = element.currentTime;
  element.src = `${url}${url.includes("?") ? "&" : "?"}retry=${Date.now()}`; // a fresh URL, so no half-broken buffer is reused
  element.currentTime = time;
  if (!document.hidden) tryPlay(); // hidden: carries on when the game comes back
});

function route() {
  const audio = audioContext();
  if (gain || !audio) return;
  gain = audio.createGain();
  audio.createMediaElementSource(element).connect(gain).connect(audio.destination);
  applyVolume();
}

function applyVolume() {
  const level = muted ? 0 : VOLUME;
  if (gain) gain.gain.value = level;
  else element.volume = level;
  element.muted = muted;
}

function tryPlay() {
  if (!wanted || !url || !element.paused) return;
  route();
  element.play().catch(() => {}); // refused without a tap: retried on the next one
}

// Retry on any tap (pointerup and touchend count as taps on iPad Safari),
// also waking the audio context if the iPad paused it (call, app switch).
function onTap() {
  if (!wanted) return;
  unlock();
  tryPlay();
}
for (const type of ["pointerup", "touchend"]) document.addEventListener(type, onTap, true);

// Pause while the game is in the background; resume when it comes back.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) element.pause();
  else tryPlay();
});

/**
 * Uses the audio file at `src` as the track; replaces any old one. Nothing is
 * downloaded until playMusic(). Resolves true once the file can play, or false
 * if it is missing or unplayable.
 */
export function setTrack(src) {
  url = src || null;
  loaded = false;
  if (url) element.src = url;
  else element.removeAttribute("src");
  tryPlay();
  if (!url) return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (ok) => {
      element.removeEventListener("loadedmetadata", yes);
      element.removeEventListener("error", no);
      if (!ok) url = null;
      resolve(ok);
    };
    const yes = () => done(true);
    const no = () => done(false);
    element.addEventListener("loadedmetadata", yes);
    element.addEventListener("error", no);
  });
}

/** Starts the track looping. Safe to call repeatedly: never overlaps. */
export function playMusic() {
  wanted = true;
  unlock(); // callers run inside a tap; this may be the very first one
  tryPlay();
}

/** Stops the track and rewinds it to the start. */
export function stopMusic() {
  wanted = false;
  element.pause();
  if (url) element.currentTime = 0;
}

/** Pauses the track where it is (no rewind). playMusic() resumes from there. */
export function pauseMusic() {
  wanted = false;
  element.pause();
}

/** Silences or restores the music without stopping it. Saved on this device. */
export function setMuted(value) {
  muted = Boolean(value);
  localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  applyVolume();
}

/** Current music state, for buttons and tests. */
export function musicState() {
  return {
    hasTrack: Boolean(url),
    duration: element.duration || 0,
    wanted,
    playing: !element.paused,
    loop: element.loop,
    muted,
    volume: Math.round((gain ? gain.gain.value : element.volume) * 100) / 100,
    time: element.currentTime,
    starts,
  };
}
