// Battle sounds: one short recorded clip per thing that happens on screen.
// Clips live in public/sounds/ (see CREDITS.md there for where each came from).
// Every sound is logged on noise.log so tests can check what played and when.
import { play, loadSounds } from '../engine/engine.js';

const clips = {
  punch: ['punch.wav', { volume: .8 }],               // a punch lands
  ouch: ['punch.wav', { volume: .6, rate: .8 }],      // the rival's punch lands on you
  miss: ['miss.wav', { volume: .55 }],                // a punch swings through air
  breath: ['breath.wav', { volume: .6 }],             // atomic breath fires
  boom: ['boom.wav', { volume: .55 }],                // atomic breath hits
  throw: ['throw.wav', { volume: .6 }],               // a building leaves the hand
  crash: ['crash.wav', { volume: .8 }],               // a building (or a fist) smashes something
  thump: ['thump.wav', { volume: .55 }],              // a thrown building lands on empty street
  growl: ['growl.wav', { volume: .5, gap: .8 }],      // the rival is about to attack
};
loadSounds(...new Set(Object.values(clips).map(([file]) => file)));

export const noise = { log: [] };
for (const [name, [file, options]] of Object.entries(clips)) {
  noise[name] = () => {
    const played = play(file, options);
    noise.log.push({ name, played, at: performance.now() });
    if (noise.log.length > 60) noise.log.shift();
    return played;
  };
}
