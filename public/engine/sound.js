// Sound: noises and simple tunes made in code with the Web Audio API.
//
// No audio files needed. For a looping music track, see music.js.
// iPad Safari only allows sound after a tap; the engine calls unlock() from
// the start button, so games never need to.

let audio = null;

/** Creates the audio context. Called by the engine from the start tap. */
export function unlock() {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  // iPad Safari also uses "interrupted" (after a call or app switch).
  if (audio.state !== "running") audio.resume();
}

/** The shared audio context, or null before the first unlock(). */
export function audioContext() {
  return audio;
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
  osc.connect(gain).connect(audio.destination);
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
