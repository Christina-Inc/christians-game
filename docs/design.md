# Design: primitives for Christian's game and its agent team

## Problem statement
Christina and her 5-year-old nephew Christian want to build a game together in one day. **Christian chooses what kind of game it is and how it looks.** They want to play every iteration on an iPad and screen-record the process to show off Murmur: a director agent spawning specialist agents on different models (Claude and Codex), running in parallel, each shipping a playable change. Today there is no repo, no deploy path to the iPad, and no Murmur workspace whose VMs can serve and test a web game. Starting every idea from a blank page would waste the session on boilerplate: iPad touch quirks, audio unlocking, canvas scaling. Shipping a finished game instead would take the design decisions away from Christian.

## Requirements
- **R1** The repo provides primitives for a touch game (screen, touch input, sound, sprites, effects, loop) but no game: no genre, theme, characters or art style.
- **R2** Whatever game is built runs in iPad Safari in portrait and landscape, using touch only.
- **R3** The house rules suit a 5-year-old: very little text, large touch targets, immediate sound and visual feedback.
- **R4** Losing is allowed, but games must not be too hard. A retry never sends him back to the very beginning.
- **R5** Every proposed change is playable on the iPad before it is merged.
- **R6** Merged changes go live at a public URL without manual deploy steps.
- **R7** Several agents can work in parallel without routinely conflicting.
- **R8** Agents on different backends (Claude and Codex) follow the same rules.
- **R9** Every change is checked automatically on an emulated iPad before review.
- **R10** A Murmur workspace runs this game's agents on a VM that can serve the game and run a headless browser.
- **R11** The design leaves room for stored data without requiring it now.
- **R12** Agents need no Vercel or Supabase credentials for the base workflow.

## Proposed design

### A static site with no build step (satisfies R2, R6)
`public/` is plain HTML, CSS and ES modules drawn on one `<canvas>`. There is no bundler, no root `package.json` and no install, so Vercel's "Other" preset serves `public/` as-is. The site behaves identically on an agent VM, in CI and on the iPad. The page shell covers the iPad specifics once:
- a viewport that blocks zoom, `touch-action: none` and suppressed long-press and gesture events;
- safe-area insets;
- a manifest and `apple-touch-icon` for full-screen "Add to Home Screen".

### Engine primitives, no game (satisfies R1, R2, R3)
`public/engine/` is a small library that knows nothing about any game:

| Module | Provides |
|---|---|
| `screen.js` | Full-screen canvas at device pixel density, resized on rotation. `screen.unit` (1/8 of the shorter side) keeps sizes consistent across iPads. |
| `input.js` | `on("tap" \| "dragStart" \| "drag" \| "dragEnd", fn)` over pointer events (multi-touch, mouse fallback). `near()` for generous hit tests. |
| `sound.js` | Web Audio synthesis: `tone`, `tune` and ready-made `sfx` (ding, boop, boing, uhOh, tada, wahWah). No audio files. |
| `music.js` | One looping music track streamed from a file URL: `setTrack`, `playMusic`, `stopMusic`, `setMuted`. Never stacks copies. |
| `sprites.js` | `drawSprite(what, …)`, where `what` is an emoji or an image file in `public/art/`, so a photo of his drawing becomes a sprite by file name. `drawText` for big outlined text. |
| `effects.js` | `burst` (sparkles or any emoji) and `shake`, so every tap feels good (R3). |
| `engine.js` | `runGame({start, update, draw})`: a start screen whose big Play button unlocks iPad audio, then the loop. Also `showButton` for full-screen single-button screens such as "try again", and `background`. Re-exports everything, so a game imports from one place. |

`public/game/game.js` is a tap-for-sparkles **sandbox**. It proves on the iPad that touch, sound and effects work, and it is meant to be replaced by whatever Christian designs (R1). The engine has no difficulty or lives system, because those depend on the game he picks. R4 is enforced through the rules in `AGENTS.md` and the playtester persona, not code.

### Dependency direction and parallel work (satisfies R7)
`game/` imports `engine/`; `engine/` never imports `game/`. Pictures live in `public/art/` and are referenced by file name. Once Christian picks a game, the director assigns each specialist its own file or folder (for example `game/player.js`, `game/levels.js`, `art/`), so their PRs rarely conflict. Engine additions go in their own PR.

### Rules for every agent: `AGENTS.md` (satisfies R3, R4, R7, R8)
`AGENTS.md` holds:
- who decides (Christian; agents don't pick a genre or style for him);
- the house rules;
- the folder table and the engine API;
- the pre-PR checklist.

Codex reads `AGENTS.md` natively, and `CLAUDE.md` is one line, `@AGENTS.md`, so every model follows the same file (R8).

### Preview per PR, deploy on merge: GitHub + Vercel (satisfies R5, R6, R12)
Christina connects the repo to Vercel once (Hobby plan, preset "Other", no build command, output `public`). Every PR gets a preview URL commented by Vercel's bot (R5). `main` deploys to production (R6). Agents only push and open PRs (R12). They run on the `murmur-coding-agent` GitHub role, which cannot merge, so merging stays Christina's on-camera moment.

### Automated iPad check (satisfies R9)
`tests/smoke.mjs` serves `public/` and opens it in Playwright Chromium with the "iPad (gen 7)" profile in landscape and portrait. It taps Play, taps the screen, fails on any page error and saves screenshots. A game adds its own assertions by exporting `check(page, failures)` from `tests/game.mjs`. `.github/workflows/ci.yml` runs the test on every PR and push to `main` and uploads the screenshots. A failure becomes a `ci_result` event, so an agent with autopilot on fixes it unprompted.

### Murmur workspace `christians-christmas-game` (satisfies R8, R10, R12)
- **VM:** `murmur-medium`, x86 with 4 vCPU and 16 GB, capped at $0.30 per hour per agent. Headless Chromium plus a coding agent fits comfortably. `murmur-small` (8 GB) would make screenshot runs slower during the filmed back-and-forth. `murmur-large` doubles the cost for no benefit on a static site.
- **Placement and access:** us-central1, with the same grants as `christina-test`.
- **Port:** 4173, labeled `game` (`node tests/serve.mjs 4173`).
- **Repo:** `Christina-Inc/christians-game`, base branch `main`, rebase on conflict.
- **Image:** recipe `christians-christmas-game/web-game-node-playwright` adds Node.js 22 and Playwright Chromium to `murmur-debian12-gce`. Until a workspace-owned image is baked and rolled out, agents install Node at session start.
- **Personas:**
  - `christians-christmas-game/kid-game-builder`: builds one idea per PR in its assigned files.
  - `christians-christmas-game/kid-game-playtester`: plays PRs on an emulated iPad like a 5-year-old and reviews them with screenshots.
  - The director uses the platform `murmur-director` persona.
- **Models:** the director chooses one per spawn. Any backend works because the rules live in `AGENTS.md` (R8).
- **Secrets:** none (R12).

### Offline play (implemented)
Christian plays on an iPad that is often away from Wi-Fi. After one online launch from the Home Screen icon, the game opens and plays with no internet: the monster maker, Battle with its music and sounds, pause and Free Play.
- `public/offline.json` lists every file the game loads; the smoke test fails if a file in `public/` is missing from it.
- `engine/offline.js` (in the page) downloads a complete copy into the Cache API, about 59 MB (the battle song is 58 MB). `public/sw.js` only serves the newest complete copy, including the byte ranges iPad Safari asks for when playing media. Before the first copy is complete everything goes to the network as before.
- Fresh deployments: every online launch or return to the app sends a HEAD per file and compares ETags (Vercel's are content hashes), then downloads only changed files into a new copy that takes over once complete. Pages already open stay on the copy they started from until they close or reload, even if the browser restarts the service worker or another tab saves a newer copy: `sw.js` records each page's copy in Cache Storage and deletes a copy only once it is neither the newest nor used by an open page. An interrupted download resumes. There is no version number to bump, so parallel PRs don't conflict.
- The page reloads into a new deployment only on the untouched monster maker; otherwise it waits for the next launch, so a fight is never interrupted.
- A small badge under the title shows ✈️ 42% while saving, ✈️ ✓ when ready, and ✈️ 42% ! when saving stopped.

### Stored data, later: Supabase (satisfies R11)
Nothing is stored today, and `localStorage` covers per-iPad progress. When a feature needs shared data (a family leaderboard, saved drawings), add the Supabase integration from Vercel's marketplace. It injects the URL and anon key as Vercel environment variables. Put row-level security on every table, keep the schema in `supabase/migrations/` reviewed in PRs, and store a Supabase access token as a Murmur personal secret only if agents must apply migrations. The browser talks to Supabase directly, so the static-site design is unchanged.

## Caller-facing interface

### Playing
- Production: the Vercel URL for `main`. Per PR: the link the Vercel bot comments.
- On the iPad: Safari → Share → **Add to Home Screen**. Open it from the icon once online and wait for ✈️ ✓ to play offline.

### Running and testing
```bash
node tests/serve.mjs 4173          # play at http://localhost:4173
cd tests && npm ci && npx playwright install chromium && npm test
```

### Writing a game against the engine (`public/game/game.js`)
```js
import { runGame, background, drawSprite, on, near, sfx, burst, showButton, screen } from "../engine/engine.js";

const dino = { x: 200, y: 300 };

runGame({
  start() {
    on("tap", (p) => {
      if (near(p, dino.x, dino.y, screen.unit)) { sfx.boing(); burst(p.x, p.y, { what: "⭐" }); }
      else sfx.boop();
    });
  },
  update(dt) { dino.x = (dino.x + screen.unit * dt) % screen.width; },
  draw() {
    background("#87ceeb", "#e0f7ff");
    drawSprite("🦖", dino.x, dino.y, screen.unit * 1.5);   // or "dino.png" from public/art/
  },
});
```

### Connecting Vercel (Christina, once)
Vercel → Add New → Project → import `Christina-Inc/christians-game` → Framework preset **Other** → leave Build Command empty → Output Directory `public` → Deploy.

### Starting the director (Christina)
```bash
murmur spawn --workspace christians-christmas-game --agent murmur-director \
  --repo https://github.com/Christina-Inc/christians-game \
  "You're the director for Christian's game. Read AGENTS.md. Christian decides what the game is and how it looks. When I tell you his idea, spawn christians-christmas-game/kid-game-builder specialists, give each its own files, and use the model I name for each."
```

| Specialist | Persona | Example model |
|---|---|---|
| Gameplay | `christians-christmas-game/kid-game-builder` | `claude-opus-5-5` |
| Art (his drawings → `public/art/`) | `christians-christmas-game/kid-game-builder` | `gpt-6.1-sol` (Codex) |
| Sounds and music | `christians-christmas-game/kid-game-builder` | `claude-sonnet-5-6` |
| Playtester | `christians-christmas-game/kid-game-playtester` | `gpt-6.1-sol` (Codex) |

Who supplies what:
- **Christian:** the game idea and the look.
- **Christina:** relays his ideas and merges.
- **The director:** persona, files and model for each spawn.
- **The workspace:** repo, VM, image and port.
- **Vercel:** preview and production URLs.

## Open questions
- **Names:** the repo is `Christina-Inc/christians-game`, a neutral name, since Christian picks the theme. The Murmur workspace keeps its original name, `christians-christmas-game`, because workspaces can't be renamed in place.
