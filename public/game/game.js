// The game: Christian decides what goes here.
//
// Right now this is a blank sandbox that proves the engine works on the iPad:
// tap anywhere for a sparkle and a sound. Replace it with whatever game he
// picks. See AGENTS.md for the engine API and the house rules.

import { runGame, background, drawSprite, drawText, on, sfx, burst, screen } from "../engine/engine.js";

let taps = 0;

runGame({
  start() {
    on("tap", ({ x, y }) => {
      taps += 1;
      sfx.ding();
      burst(x, y);
    });
  },

  draw() {
    background("#1b2a4a", "#3a5a8c");
    drawSprite("👆", screen.width / 2, screen.height / 2, screen.unit * 1.5);
    if (taps) drawText(String(taps), screen.width / 2, screen.height / 2 + screen.unit * 1.4, screen.unit * 0.7);
  },
});
