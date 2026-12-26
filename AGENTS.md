# Agent guide: Christian's Game

Every agent working here reads this file: Claude reads it through `CLAUDE.md`, and Codex and other agents read it directly.

## Who this is for
- The player and game designer is **Christian, age 5**, playing on an **iPad in Safari** (often added to the Home Screen so it opens full-screen).
- **He decides what kind of game this is and how it looks.** His aunt types what he says. Take his ideas literally and make them fun. Don't steer him toward a genre, theme or art style he didn't ask for. If he hasn't decided something yet, leave it open rather than inventing it.

## House rules
1. **Touch first.** Everything must work by touch alone, with no hover or right-click. Every touch target is at least 88 CSS px; bigger is better. On a computer, keys and the mouse press the same on-screen buttons (`game/keyboard.js`); key hints only show with a mouse or after a key press, never on the iPad.
2. **Losing is OK; being too hard is not.** Keep speeds slow, tap areas generous and retries quick (restart the current level, not the whole game). Losing looks and sounds silly, never scary or mean. If a change makes the game harder, say so in the PR.
3. **Little text.** He can't read yet. Use pictures, sounds, motion and progress bars. Short words and numbers are OK.
4. **Instant feedback.** Every tap makes a sound and a visual effect.
5. **Works on iPad Safari,** in portrait and landscape.
6. **Small changes.** Make one idea per pull request so each gets its own Vercel preview he can play.

## How the code is organized
A static site in `public/` with **no build step and no runtime dependencies**. Vercel serves `public/` as-is.

| Folder | What it is | Who changes it |
|---|---|---|
| `public/engine/` | Reusable primitives: screen, touch input, sound, sprites, effects, game loop. Knows nothing about any particular game. | Rarely. Only to add a primitive a game needs, as its own PR. |
| `public/game/` | The game Christian designs. Starts as a tap-for-sparkles sandbox. | Feature agents. Split into more files as the game grows. |
| `public/art/` | Pictures: photos of his drawings, generated art. Drawn by file name. | Art agents. |
| `public/sounds/` | Short recorded sound effects (CC0 / public domain, credited in `CREDITS.md`). Played by file name. | Sound agents. |
| `tests/` | iPad smoke test and local server. Add game checks in `tests/game.mjs`. | Anyone adding a check. |
| `public/offline.json`, `public/sw.js` | Offline play: the list of every file the game loads, and the service worker that serves the saved copy. | **Add every new file in `public/` to `offline.json`** (the test fails and names it otherwise). `sw.js` rarely. |

Dependencies go one way: `game/` imports `engine/`; `engine/` never imports `game/`. When several agents work at once, give each a different file or folder (for example `game/player.js`, `game/levels.js`, `art/`) so their PRs don't conflict.

## Engine API (import everything from `../engine/engine.js`)
```js
import { runGame, background, drawSprite, drawText, on, near, sfx, tone, tune, play, loadSounds, effectsVolume, burst, shake, showButton, preload, screen, ctx } from "../engine/engine.js";

runGame({
  start() {},      // after the Play tap; sound works from here
  update(dt) {},   // every frame; dt in seconds
  draw() {},       // every frame
});
```
- `screen.width`, `screen.height`, `screen.unit`: CSS pixels. `unit` is 1/8 of the shorter side; size things in units so they fit every iPad.
- `on("tap" | "dragStart" | "drag" | "dragEnd", fn)`: touch handlers. `near(point, x, y, radius)` is a generous hit test.
- `drawSprite(what, x, y, size, {rotation, alpha, flip})`: `what` is an emoji (`"🦖"`) or a file in `public/art/` (`"dino.png"`).
- `drawText(text, x, y, size, {color, outline})`: big outlined text. `background(top, bottom)`: gradient fill.
- `sfx.ding / boop / boing / uhOh / tada / wahWah()`, `tone(freq, start, dur, opts)`, `tune([[freq, beats], ...])`: sounds with no files.
- `loadSounds("crash.wav", ...)` then `play("crash.wav", {volume, rate, gap})`: short recorded clips from `public/sounds/`. Repeats closer than `gap` seconds are skipped, a replay fades out the previous copy and at most 4 clips sound at once, so fast tapping never piles up noise. Every clip needs a row in `public/sounds/CREDITS.md` (source, author, CC0/public-domain license). All effects share one `effectsVolume(0–1)` knob; music should get its own.
- `setTrack(url)`, `playMusic()`, `stopMusic()`, `pauseMusic()` (keeps its place), `setMuted(bool)`, `musicState()`: one looping music track. `playMusic()` is safe to call again; it never stacks a second copy. Battle music is `public/music/battle.wav` (used with permission); keep one copy, no extra formats.
- `burst(x, y, {what, count})`, `shake(seconds)`: juice. `showButton(label, onTap, {emoji, color})`: one big full-screen button, for example "try again".
- `setupOffline({ badge, idle })`, `offlineState()`: saves every file in `public/offline.json` so the game opens and plays with no internet after one online launch; `badge` shows ✈️ 42% / ✈️ ✓ / ✈️ 42% !. New deployments are fetched on each online launch (only changed files) and reload the page only while `idle()` is true and the screen is untouched, so fights are never interrupted. `game.js` already calls it.
- `window.__game` exposes `{ running, game }` for tests. Put any game state you want tests to read on the game object.

## Before opening a PR
```bash
cd tests && npm ci && npx playwright install chromium   # first time on a VM
npm test                                                # plays it on an emulated iPad
```
- The test must pass. Look at `tests/screenshots/` and embed the landscape one in the PR.
- To play it yourself, run `node tests/serve.mjs 4173` and open port 4173.
- The PR description starts with one sentence a 5-year-old would understand, then the technical details.

## Deploys
Vercel deploys every PR to a preview URL (its bot comments the link) and deploys `main` to the live site. Agents never need Vercel credentials.
