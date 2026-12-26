# Christian's Game 🎮

A game for iPad designed by Christian (age 5) and built by a team of AI agents on [Murmur](https://murmur.dev).

**What kind of game is it? Christian hasn't decided yet.** This repo starts with the primitives a touch game needs: a full-screen iPad canvas, touch input, sounds made in code, emoji or drawing sprites, sparkle effects and a game loop. It also starts with a sandbox where every tap sparkles. He picks the game and the look, and agents build it one pull request at a time.

## Play
- **Live:** deployed by Vercel from `main`.
- **On iPad:** open the link in Safari, then Share → **Add to Home Screen** to play it full-screen.
- **Offline (car, plane, no Wi-Fi):** after adding it to the Home Screen, open it **from the Home Screen icon** once while online and leave it on the monster screen until the badge under MY MONSTER shows **✈️ ✓** (it shows ✈️ and a percentage while saving; ✈️ 42% ! means it stopped and carries on next time it's online). It saves about 59 MB, mostly the battle song. After that it opens and plays with no internet; when online it picks up new versions by itself.
- **Locally:** `node tests/serve.mjs` (needs Node 18+), then open http://localhost:4173.

## How it's built
- `public/engine/` holds the reusable primitives. `public/game/` is the game itself. `public/art/` holds pictures.
- `tests/` has an iPad smoke test (Playwright) that taps through the game and takes screenshots.
- [`AGENTS.md`](AGENTS.md) has the house rules, the engine API and the folder ownership every agent follows.
- [`docs/design.md`](docs/design.md) explains how GitHub, Vercel, the Murmur agent team and (optionally) Supabase fit together.
