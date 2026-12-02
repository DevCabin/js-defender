# JS Defender developer notes

## Run it

Open `index.html` in a modern browser, or serve the repository with `python -m http.server 8000` and visit `http://localhost:8000`. There are no game dependencies or build steps. Run `node --test tests/movement.test.cjs` for the movement regression checks. The tests use Node's built-in runner; Node is not needed to play.

## Follow the code

The whole game is in `index.html`. Start with `gameLoop()` near the end, then jump to the function for the part you want to understand:

- `updatePlayer()`: controls, acceleration, camera follow, and the existing weapon triggers.
- `spawnEnemy()` and `updateEnemies()`: which enemies appear and how each moves.
- `draw()` and `updateUI()`: canvas sprites and HTML HUD.
- `showShop()`, `purchaseUpgrade()` and `closeShop()`: the shop breaks up the run. The leaderboard is separate and uses browser storage.

## Restoration pass: ship and Sandworm

The old control code treated its frame multiplier like seconds. A 60 FPS frame damped nearly all of the ship's speed, while many smaller frames behaved very differently. Now `updatePlayer()` takes elapsed seconds and targets 235 pixels per second (up from 185), with the same easing and braking timings. `glideAxis()` eases toward that speed while a direction is held and brakes sooner on release. It integrates velocity over the frame, so one long step and several short steps cover the same distance. WASD and arrows use the same controls; diagonal input is normalized. Enemy and weapon timing outside this change still uses the older game units.

The Sandworm used to spawn at the bottom, then snap to the top on its first update because its loop started in the wrong phase. Its first position now matches phase `.75`, the lower-left corner. That leg climbs continuously, taking about 4.5 seconds to reach the top. The cyan diamond Bouncer, enemy hit points, and shop balance are unchanged.

**Try this:** Tap a movement key, then hold it for a second and release. The tap should nudge the ship; the hold should ramp up smoothly. To tune how it feels, start with `SHIP_SPEED` and `SHIP_THRUST_TIME`, not the overall game-speed multiplier.
