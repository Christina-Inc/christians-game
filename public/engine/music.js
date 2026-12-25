// Music: one looping background track at a time, streamed from a file URL.
//
//   followMusic(pick)  pick() returns the track URL for "right now" (or null for
//                      silence). The music follows it: same track keeps playing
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

import { audioContext, unlock } from "./sound.js";

const VOLUME = 0.35; // under the sfx, which are short and loud
const FADE = 0.6; // seconds to fade out the old track when the scene changes
const MUTE_KEY = "music-muted";

const element = new Audio();
element.loop = true;
element.preload = "none";
element.setAttribute("playsinline", "");

let pick = () => null;
let track = null; // URL loaded in the element
let fading = false;
let unlocked = false; // a tap has let the element play
let fader = null; // gain for scene fades
let master = null; // gain for volume and mute
let starts = 0; // times playback began (for tests)
let switches = 0; // times the track changed (for tests)
let muted = localStorage.getItem(MUTE_KEY) === "1";

element.addEventListener("play", () => { starts += 1; });

function route() {
  const audio = audioContext();
  if (master || !audio) return;
  fader = audio.createGain();
  master = audio.createGain();
  audio.createMediaElementSource(element).connect(fader).connect(master).connect(audio.destination);
  applyVolume();
}

function applyVolume() {
  if (master) master.gain.value = muted ? 0 : VOLUME;
  else element.volume = muted ? 0 : VOLUME;
  element.muted = muted;
}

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
    if (want === track) {
      // The scene came back during the fade: carry on where it was.
      if (fader && audio) fader.gain.setTargetAtTime(1, audio.currentTime, FADE / 4);
    } else load(want);
    play();
  }, FADE * 1000);
}

function sync() {
  if (fading) return;
  const want = pick() || null;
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
  else sync();
});

/** Plays whatever track `choose()` returns, following it as it changes. */
export function followMusic(choose) {
  pick = choose;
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
    time: element.currentTime,
    duration: element.duration || 0,
    starts,
    switches,
  };
}
