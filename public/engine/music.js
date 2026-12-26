// Music: one looping background track at a time, streamed from a file URL.
//
//   followMusic(pick)  pick() returns the track URL for "right now" (or null to
//                      pause where it is). The music follows it: same track keeps playing
//                      untouched, a new track fades the old one out first.
//   setMuted(bool)     silence music without stopping it; remembered on this device
//   musicState()       what is playing, for buttons and tests
//
// There is only ever one audio element, so tracks can never overlap or stack.
// iPad Safari only starts media from a tap: the music checks pick() after
// every tap (once the game has handled it) and every frame, and the first tap
// anywhere starts it. Nothing downloads before then, so game load never waits.
// Music pauses while the page is hidden. Volume uses the shared Web Audio
// context, because iPad Safari ignores element.volume.

import { audioContext, onEffect, unlock } from "./sound.js";

const VOLUME = 0.35; // default track level; followMusic() can set one per track
// While a recorded effect plays the music dips a further 8 dB (DUCK), so even
// the quiet rival growl stays clear, then comes back once the effect ends.
const DUCK = 0.4;
const DUCK_RELEASE = 0.25; // seconds
const FADE = 0.6; // seconds to fade out the old track when the scene changes
const MUTE_KEY = "music-muted";

const element = new Audio();
element.loop = true;
element.preload = "none";
element.setAttribute("playsinline", "");

let pick = () => null;
let levels = {}; // track URL -> volume
let track = null; // URL loaded in the element
let fading = false;
let unlocked = false; // a tap has let the element play
let fader = null; // gain for scene fades
let master = null; // gain for volume and mute
let duck = null; // gain that dips under sound effects
let duckUntil = 0;
let starts = 0; // times playback began (for tests)
let switches = 0; // times the track changed (for tests)
let muted = localStorage.getItem(MUTE_KEY) === "1";

element.addEventListener("play", () => { starts += 1; });

function route() {
  const audio = audioContext();
  if (master || !audio) return;
  fader = audio.createGain();
  duck = audio.createGain();
  master = audio.createGain();
  element.volume = 1; // from here the gains set the level (a saved mute may have zeroed it)
  audio.createMediaElementSource(element).connect(fader).connect(duck).connect(master).connect(audio.destination);
  applyVolume();
}

function applyVolume() {
  const level = muted ? 0 : levels[track] ?? VOLUME;
  if (master) master.gain.value = level;
  else element.volume = level;
  element.muted = muted;
}

// Dip under each recorded effect, then come back up once the last one ends.
onEffect((seconds) => {
  const audio = audioContext();
  if (!duck || !audio) return;
  const now = audio.currentTime;
  duckUntil = Math.max(duckUntil, now + seconds);
  duck.gain.cancelScheduledValues(now);
  duck.gain.setTargetAtTime(DUCK, now, 0.015);
  duck.gain.setTargetAtTime(1, duckUntil, DUCK_RELEASE / 3);
});

function load(src) {
  track = src;
  switches += 1;
  if (src) element.src = src;
  else {
    element.pause();
    element.removeAttribute("src");
  }
  if (fader) {
    fader.gain.cancelScheduledValues(0);
    fader.gain.value = 1;
  }
  applyVolume();
}

function play() {
  if (!track || !element.paused || document.hidden) return;
  route();
  element.play().then(() => { unlocked = true; }, () => {}); // refused: retried on the next tap
}

// Fades the current track out, then loads whatever pick() wants by then.
function fadeOut() {
  fading = true;
  const audio = audioContext();
  if (fader && audio) fader.gain.setTargetAtTime(0, audio.currentTime, FADE / 4);
  setTimeout(() => {
    fading = false;
    const want = pick() || null;
    if (want === track || !want) {
      // The scene came back during the fade (or paused): keep this track's place.
      if (fader && audio) fader.gain.setTargetAtTime(1, audio.currentTime, FADE / 4);
      if (!want) return element.pause();
    } else load(want);
    play();
  }, FADE * 1000);
}

function sync() {
  if (fading) return;
  const want = pick() || null;
  if (!want) return element.pause(); // pause in place; the same track resumes from here
  if (want !== track) {
    if (track && !element.paused && unlocked) return fadeOut();
    load(want);
  }
  play();
}

// After every tap (bubble phase on window, so the game's own handlers have
// already changed scene). pointerup and touchend count as taps on iPad;
// keydown covers keyboard play on a computer.
function onTap() {
  unlock(); // also wakes the audio context after a call or app switch
  sync();
}
for (const type of ["pointerup", "touchend", "keydown"]) window.addEventListener(type, onTap);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) element.pause();
  else if (unlocked) sync(); // only resume music a tap has already started
});

/**
 * Plays whatever track `choose()` returns, following it as it changes.
 * `volumes` optionally sets a level per track URL (default 0.35).
 */
export function followMusic(choose, volumes = {}) {
  pick = choose;
  levels = volumes;
  const frame = () => {
    if (unlocked) sync();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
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
    track,
    playing: !element.paused,
    loop: element.loop,
    muted,
    volume: Math.round((master ? master.gain.value : element.volume) * 100) / 100,
    duck: duck ? Math.round(duck.gain.value * 100) / 100 : 1,
    elementVolume: element.volume,
    time: element.currentTime,
    duration: element.duration || 0,
    starts,
    switches,
  };
}
