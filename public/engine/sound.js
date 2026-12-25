// Sound: noises and simple tunes made in code with the Web Audio API.
//
// Short recorded clips in public/sounds/ play through play(name).
// For a looping music track, see music.js (it has its own volume and mute).
// iPad Safari only allows sound after a tap; the engine calls unlock() from
// the start button, so games never need to.
//
// Everything here goes through one "effects" volume knob, kept apart from
// any music so each can be turned up or down on its own.

let audio = null;
let effects = null;
let effectsLevel = 1;

/** Creates the audio context. Called by the engine from the start tap. */
export function unlock() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    effects = audio.createGain();
    effects.gain.value = effectsLevel;
    effects.connect(audio.destination);
  }
  // iPad Safari also uses "interrupted" (after a call or app switch).
  if (audio.state !== "running") audio.resume();
}

/** The shared audio context, or null before the first unlock(). */
export function audioContext() {
  return audio;
}

/** Sets the sound-effects volume (0–1). Music, if any, has its own knob. */
export function effectsVolume(level) {
  effectsLevel = Math.max(0, Math.min(1, level));
  if (effects) effects.gain.setTargetAtTime(effectsLevel, audio.currentTime, 0.02);
  return effectsLevel;
}

let effectListener = null;

/**
 * Engine-internal: calls `fn(seconds)` whenever a recorded clip starts, so
 * music.js can dip under it. Synth tones (taps) don't count.
 */
export function onEffect(fn) {
  effectListener = fn;
}

const clips = new Map();
const voices = [];
const MAX_VOICES = 4;

/** Starts downloading clips (file names in public/sounds/) so play() is instant later. */
export function loadSounds(...names) {
  for (const name of names) {
    if (clips.has(name)) continue;
    const clip = { buffer: null, decoding: null, last: -Infinity };
    clip.bytes = fetch(new URL(`../sounds/${name}`, import.meta.url))
      .then((response) => response.ok ? response.arrayBuffer() : null)
      .catch(() => null);
    clips.set(name, clip);
  }
}

function decode(clip) {
  clip.decoding ||= clip.bytes.then((bytes) => bytes && new Promise((resolve) =>
    audio.decodeAudioData(bytes, resolve, () => resolve(null)))).then((buffer) => (clip.buffer = buffer));
  return clip.decoding;
}

function fade(voice, seconds = 0.04) {
  const t = audio.currentTime;
  voice.gain.gain.cancelScheduledValues(t);
  voice.gain.gain.setValueAtTime(voice.gain.gain.value, t);
  voice.gain.gain.linearRampToValueAtTime(0, t + seconds);
  voice.source.stop(t + seconds + 0.01);
}

/**
 * Plays a recorded clip from public/sounds/ right now. Options: volume (0–1),
 * rate (1 = normal pitch), gap (seconds: repeats of the same clip closer than
 * this are skipped, so fast tapping never piles sounds up). A new play of the
 * same clip fades out the old one, and at most four clips sound at once.
 * Returns false when the clip was skipped or isn't ready yet.
 */
export function play(name, { volume = 1, rate = 1, gap = 0.12 } = {}) {
  if (!audio) return false;
  loadSounds(name);
  const clip = clips.get(name);
  if (!clip.buffer) {
    decode(clip);
    return false;
  }
  const now = audio.currentTime;
  if (now - clip.last < gap) return false;
  clip.last = now;
  for (const voice of voices) if (voice.name === name && !voice.fading) { voice.fading = true; fade(voice); }
  const live = voices.filter((voice) => !voice.fading);
  if (live.length >= MAX_VOICES) { live[0].fading = true; fade(live[0]); }
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = clip.buffer;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(effects);
  const voice = { name, source, gain, fading: false };
  voices.push(voice);
  source.onended = () => voices.splice(voices.indexOf(voice), 1);
  source.start(now);
  effectListener?.(clip.buffer.duration / rate);
  return true;
}

/** Decodes every loaded clip now (call after unlock) so the first play isn't skipped. */
export function warmSounds() {
  if (audio) for (const clip of clips.values()) decode(clip);
}

/**
 * Plays one note. `freq` in Hz, `start` and `duration` in seconds from now.
 * Options: type ("sine" | "triangle" | "square" | "sawtooth"), volume (0–1),
 * slideTo (Hz, for swoops).
 */
export function tone(freq, start = 0, duration = 0.2, { type = "triangle", volume = 0.15, slideTo } = {}) {
  if (!audio) return;
  const t = audio.currentTime + start;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(effects);
  osc.start(t);
  osc.stop(t + duration);
}

/** Plays a list of [freq, beats] notes. Returns the length in seconds. */
export function tune(notes, { beat = 0.25, ...options } = {}) {
  let t = 0;
  for (const [freq, beats] of notes) {
    if (freq) tone(freq, t, beats * beat * 0.9, options);
    t += beats * beat;
  }
  return t;
}

/** Ready-made sounds for common moments. */
export const sfx = {
  ding: () => { tone(880, 0, 0.15); tone(1320, 0.07, 0.2, { volume: 0.1 }); },
  boop: () => tone(300, 0, 0.12, { type: "sine", slideTo: 450, volume: 0.08 }),
  boing: () => tone(200, 0, 0.3, { type: "sine", slideTo: 800, volume: 0.15 }),
  uhOh: () => { tone(520, 0, 0.18); tone(390, 0.16, 0.25); },
  tada: () => tune([[523, 1], [659, 1], [784, 1], [1047, 3]], { beat: 0.1, type: "square", volume: 0.07 }),
  wahWah: () => { tune([[392, 1], [370, 1], [349, 1]], { beat: 0.3 }); tone(330, 0.9, 0.7, { slideTo: 300 }); },
};
