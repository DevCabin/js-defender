# JS Defender: junior developer walkthrough

JS Defender is an endless side-scrolling arcade game. You pilot a ship over generated terrain, survive waves, and earn credits to spend at a shop during the run. The browser runs the entire game from one HTML file. There is no framework, build step, or game server.

By the end of this guide you should be able to open the code, follow a key press all the way to a moving ship or a hit, and know which section to edit without accidentally changing another part of the game.

## 1. Run it and know where to look

Open [index.html](index.html) in a desktop browser. If you want a local URL and have Python installed, run this from the repository folder and visit http://localhost:8000:

```sh
python -m http.server 8000
```

Use **arrows or WASD** to move, **Space** to fire, **B** for the game's bomb, and **T** for the game's torpedo after buying that upgrade. **Enter** can start the run or close the shop. Play long enough to see the shop before reading its code. Use the browser console for runtime errors.

| File | What belongs there |
| --- | --- |
| [index.html](index.html) | All of the game: page layout, styles, Canvas drawing, rules, inputs, and sound. |
| [README.md](README.md) | Player-facing overview and controls. For exact current behavior, use this guide and the code. |
| [vercel.json](vercel.json) | Static hosting configuration. Vercel serves the HTML page; it does not run the game logic. |
| [tests/movement.test.cjs](tests/movement.test.cjs), [tests/shop.test.cjs](tests/shop.test.cjs), [tests/waves.test.cjs](tests/waves.test.cjs) | Node regression checks for ship motion, the Sandworm entrance, opening wave timing, prices, purchases, and duplicate shop closes. |

**Where to open the code:** Search for `function gameLoop` near the bottom of `index.html`. Keep a second editor tab on the top of the same file so you can jump between the loop and the state it updates.

## 2. The screen and the state are different things

The HTML has two canvases. **`gameCanvas`** is the 1200 × 600 drawing surface for the world; **`powerMeter`** is the smaller shield bar. The ship, enemies, and shots are drawings, not HTML elements. Score, lives, bombs, elapsed time, parsecs, and ship level are ordinary HTML elements. Readouts can change because JavaScript writes their text. The start, shop, and game-over screens are positioned HTML overlays above the canvas. The CSS owns their appearance and the shop's fade; it doesn't decide when the shop opens. The browser-tab icon is a small SVG embedded in the document head as a data URL. It stays part of the single-file game, so no extra asset route is needed on Vercel. When editing it, check the silhouette at 16 × 16 pixels as well as full size.

The script's **Canvas & Core** section grabs the canvas and its drawing context, and holds the run's shared data. **Entities & World** holds the player object and the arrays for terrain, stars, enemies, bullets, pickups, and explosions. The **Upgrades** section stores each upgrade as a tier from 0 to 3; `getShipLevel()` adds those tiers for the HUD. Nothing in the Canvas remembers any of this: `draw()` rebuilds the picture from the current state each frame.

Separate these three kinds of numbers when editing:

- **Simulation:** `player.x`, `player.vx`, and `enemy.health` tell you what is true right now.
- **Presentation:** the position of a ship on screen depends on the camera. The shield bar turns a percentage into a width.
- **Progress:** `score` is for the run's result; `credits` buy upgrades. Spending credits does not subtract points. Credits and upgrades reset next run; the local top-ten list does not.

## 3. From page load to the next run

1. **Init:** The last lines of the script load saved scores, render the start-screen leaderboard, and initialize terrain and stars. Sound is set up on the first key press or click. The animation loop does not run yet.
2. **Start:** `startGame()` reads the player name, hides the start screen, and sets `gameState` to `playing`. `resetGameVars()` clears held keys, entities, timers, and upgrades and restores the ship and starting resources. The new world regenerates, then `startMainLoop()` records the current timestamp and requests the first frame.
3. **Shop:** About 30 seconds into a run, the loop calls `showShop()`. The shop state prevents gameplay updates. `closeShop()` hides the overlay after its fade, returns to `playing`, and starts the loop with a fresh timestamp. It keeps the same player, terrain, and enemies.
4. **Game over:** Collisions can drain the shield. When the shield reaches zero, a life is spent and the shield refills. With no lives left, `gameOver()` adds survival and distance bonuses to the score, saves it, and displays the game-over screen. **Play Again** calls `resetGame()` to return to the start screen; actually starting again calls `resetGameVars()`.

```text
start → playing ⇄ shop
            ↓
         gameOver → start
```

## 4. Read one frame in order

`requestAnimationFrame` asks the browser for the next drawing opportunity. Its callback receives a timestamp, not a guaranteed 60 FPS step. `gameLoop(now)` exits if the game isn't playing; otherwise it measures the elapsed time, caps a very long frame at 100 ms, and updates `gameTime`.

| Order inside gameLoop | What it hands to the next step |
| --- | --- |
| `updatePlayer()` | New ship position and camera position; may add player shots. |
| `updateBullets()` | Moves and prunes projectiles. A falling bomb can affect nearby enemies here. |
| `updateEnemies()` | Moves enemies, adds enemy shots, and removes defeated enemies or ones left behind. Defeats can add score, credits, and pickups. |
| `updatePowerUps()`, `updateExplosions()` | Applies pickups to the player and expires old visual effects. |
| `checkCollisions()` | Reduces health or shield for overlaps. It can trigger `gameOver()`. Because it runs after `updateEnemies()`, a regular projectile kill is normally paid out on the next update. |
| `spawnEnemy()`, shop check | Adds new threats using the current camera and elapsed time; decides whether the shop should open. |
| `draw()`, `updateUI()` | Draw the Canvas from state and update the HTML counters, then request another frame. |

**Timing gotcha:** Ship movement and the Sandworm's travel use **unscaled seconds**. Several older systems still use milliseconds adjusted by `gameSpeed`, or use `dt`, which is that adjusted time divided by 16.67 ms. A `dt` around 1 means roughly one legacy game frame, not one second. Don't substitute those values for one another. The old ship slowdown came from mixing these units.

## 5. Walk the code by following player actions

### Hold Right: Input → Updates → Entities & World → FX & UI

The key listeners lowercase key names and set flags in `keys`; releasing a key clears its flag. Switching out of the page or opening the shop clears held input. When the next frame calls `updatePlayer()`, it turns the four direction flags into horizontal and vertical intent. The axes are independent: a vertical input never reduces forward speed. A diagonal covers more total ground than a straight line because both axes are moving.

`glideAxis()` eases current speed toward target speed, or toward zero on release. It calculates both the next velocity and the distance traveled during this step; that is why a second's motion can match at 30, 60, and 120 FPS. `SHIP_HORIZONTAL_SPEED` is **484.6875 px/s**, 50% above the previous live top speed. `SHIP_VERTICAL_SPEED` remains **323.125 px/s**. `SHIP_THRUST_TIME` and `SHIP_BRAKE_TIME` control how quickly the ship responds, separately from the speed limit. The ship stops at the vertical edges. Positive horizontal travel adds to the distance counter.

The player moves in **world coordinates**; the camera follows. If the ship is at world x = 1,500 and `cameraX` is 900, the ship draws at screen x = 600. `draw()` uses `ctx.translate(-cameraX,0)` to apply this conversion to everything drawn in world coordinates. It offsets stars differently so they appear farther away.

**Terrain and Stars:** `initTerrain()` seeds the first stretch with points. As you fly right, `generateTerrainSegment()` adds points ahead of the camera. `getTerrainHeight(x)` finds the neighboring points and blends their heights. The dinosaur and falling bombs query that same ground line, so terrain is not just decoration. The stars are initialized separately for the background. Generation is random, not a saved or repeatable map seed.

### Hold Space: Input → Weapons → Updates → Collisions → FX & UI

While Space stays held, `updatePlayer()` accumulates elapsed time until it's ready for the next shot. `shoot()` adds a projectile object at the ship's nose. Without upgrades it is a laser; the plasma tier can change the primary shot, and other purchased tiers can add extra shots. **B** uses a bomb from inventory; **T** needs an unlocked torpedo and a ready cooldown. Those handlers create objects in `bullets`; they don't draw directly.

`updateBullets()` moves projectiles, steers the in-game homing ones, and removes those outside the play area. `checkCollision(a,b)` compares the rectangular bounds of two objects. If a shot overlaps an enemy, `checkCollisions()` deducts health and usually removes the shot. On the next pass, `updateEnemies()` sees any enemy at zero health, awards points and credits, and may call `spawnPowerUp()`. `draw()` and the HUD then show the new state.

### Watch a wave: Spawning → Updates → Power-ups

`spawnEnemy()` decides whether to add a regular enemy this frame, choosing from weighted types and applying time-based caps or tiers. The first regular enemy spawns around 3 seconds in; until the first shop, `regularEnemyDue()` gives the next one a gap of 3.3–4.5 seconds. This keeps a slow start from depending on random per-frame rolls. After the first shop, the original time-scaled spawn chance takes over. Replay resets `nextOpeningEnemyAt`. Normal enemies appear beyond the right edge. Mini-bosses use a separate timer. The Sandworm gets its first chance at about three minutes of game time; its phase starts at the lower-left and advances around the perimeter. The cyan Bouncer is a different enemy and reverses at its vertical bounds.

`updateEnemies()` is where types do different things. A dinosaur uses terrain height; the Bouncer changes heading at a boundary; the Sandworm converts its current phase into a position. Putting a new entry in the spawn pool alone won't give it unique movement or art: look at both `updateEnemies()` and `draw()`.

`spawnPowerUp()` drops an item, and `updatePowerUps()` controls how it drifts, moves toward the ship, expires, and applies its effect on pickup. The pickup grants score and can refill bombs, restore shield, or add a life. `createExplosion()` starts a short visual effect, and `updateExplosions()` ages it out. Neither effect changes player input.

### Spend credits: Spawning and Updates → Shop → Upgrades → Weapons

Defeating enemies adds **credits**, which you can track in the HUD before the shop opens. In `updateEnemies()`, a defeated enemy pays out once before it is removed. `creditsForDefeat()` takes the old amount from `BASE_ENEMY_CREDITS`, triples it, and rounds to the nearest 5. A fighter pays 5 credits (1 × 3 rounds to 5), a mini-boss pays 150, and a Sandworm pays 360. The separate score calculation and shop prices do not use this multiplier. `upgradeCatalog` stores the name and three prices for each item; `getUpgradeOffer()` turns the current tier into the next available offer. The same offer supplies both the displayed price and the actual charge. `updateShopButtons()` creates real buttons with click listeners and disables unaffordable ones with an exact shortfall. `purchaseUpgrade()` checks that the shop is open, verifies the offer and balance, deducts credits, and updates the tier, HUD, and status message. When play resumes, the shooting and pickup functions read the new tiers.

**Keyboard detail:** A focused button already knows how to handle Enter. The document-level Enter shortcut now leaves the button alone instead of also closing the shop. `shopClosing` keeps a rapid click and key press from scheduling two animation loops during the fade. On a short screen, the shop itself scrolls so its offers and **Continue Game** can all be reached.

### Hear or save the result: Audio and Scores

The two **Audio** sections do different work. The first creates a Web Audio context after a user gesture; the later one contains `playSound()` and the short effects triggered by gameplay. This game synthesizes its sounds rather than loading audio assets. The scoring section reads and writes the `defenderHighScores` browser-storage key, sorts the entries, keeps the top ten, and renders them in the start and game-over overlays. Scores on one browser are not shared with another.

## 6. Make your first change without getting lost

| I want to change… | Start here | Retest this |
| --- | --- | --- |
| The speed limit or steering feel | `SHIP_HORIZONTAL_SPEED`, `SHIP_VERTICAL_SPEED`, `SHIP_THRUST_TIME`, `SHIP_BRAKE_TIME` | Tap, hold, release, reverse, and try a diagonal. Confirm a higher frame rate doesn't make flying faster. |
| An enemy's silhouette or color | The corresponding branch of `draw()` | Check the art still lines up with the enemy's rectangle. If only the art changes, hit detection stays the same. |
| How often a threat appears | `spawnEnemy()` or the boss timers | Check the opening minute and a later part of the run separately. |
| An upgrade price | `upgradeCatalog` and `getUpgradeOffer()`, then read `purchaseUpgrade()` | Try unaffordable and affordable purchases, then continue and check the purchased effect. |

For a safe first exercise, change only the ship's max speed in a local copy. Predict what changes and what stays the same, then test one-second straight and diagonal moves. Leave the weapon and enemy timings alone. Use the same method on a future patch: change one setting, predict where the result will show up, and check it at the game's actual controls.

```sh
node --test tests/movement.test.cjs tests/shop.test.cjs tests/waves.test.cjs
```

The tests run the inline game script in a small mocked browser environment. They catch movement and shop regressions without a Canvas renderer; they do **not** prove that the game looks or feels right. In a real browser, smoke-test Start, steering, firing, entering and leaving the shop, and **Play Again**. A Vercel deployment is separate from a GitHub push; when checking the public build, verify the page is serving the intended revision before judging the change.


### Double-air playtest

The 50%-faster flight preview now adds a wingmate to every regular fighter, bomber, or bouncer arrival. `addAirWingmate()` offsets both coordinates without drawing more random numbers; each pair shares the same initial enemy stats. The opening timer, later spawn rolls, ground dinosaur cap, bosses, and enemy stats are unchanged.


### Red mini-boss movement

The red mini-boss now enters low and rises in a bounded, eased sweep. `MINI_BOSS_SWEEP_RATE` controls that sweep in real seconds, independently of the old scaled `dt`. One climb takes about eight seconds, and its whole sprite stays inside the screen vertically. Its horizontal travel, shots, health, and spawn timing are unchanged, as is the Sandworm.
