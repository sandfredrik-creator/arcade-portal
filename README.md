# ISO ARCADE 3D — Pac-Man, Bomberman & Arkanoid

A cross-platform **Isometric 3D WebGL Arcade Suite** featuring **Pac-Man 3D**, **Bomberman 3D**, and **Isometric Arkanoid**, built with custom 3D visuals, open-source CC0 retro sound effects, and full support for **PC, iPad, Phone, and Gamepads/Joysticks**.

**Play Live:** https://sandfredrik-creator.github.io/arcade-portal/

---

## Included Arcade Games

### 01. ISO PAC-MAN 3D
- **Authentic 1980 Arcade Rules**: Exact 28×31 maze (240 dots + 4 power pellets), Blinky (+ Cruise Elroy), Pinky, Inky & Clyde personalities, Scatter/Chase waves, warp tunnel, bonus fruits (Cherry → Key), and extra life at 10,000 pts.
- **Full-3D Sculpted Characters**: Articulated hinged-jaw 3D Pac-Man with directional eyes, and full-3D sculpted ghosts with undulating rounded scalloped skirts, 3D frightened zig-zag faces, and floating eyes-only retreat.
- **Pac-Mania Jump & 4 Camera Modes**: Leap over ghosts with a timed jump (`Space` / Tap / `A`), plus `ISO FOLLOW`, `FPV` (down inside towering corridors!), `45° DIAMOND`, and `FULL BOARD`.

### 02. ISO BOMBERMAN 3D
- **Battle Mode (1–3 AI Rivals) & Classic Solo Stage Mode (0 AI)**:
  - **1–3 AI Rivals**: Smart tactical AI bots (Red, Blue, Gold) with blast-danger avoidance, clear line-of-sight targeting, power-up hunting, Best-of-3 rounds, Sudden Death closing walls, and 3× fast-forward spectating.
  - **0 AI (Solo Stage Mode)**: Clear waves of dynamic 3D classic monsters (Balloom, Onil, Minvo), uncover power-ups and the glowing beacon Exit Door, and advance through themed stages.
- **All Classic Power-Ups**: `+BOMB`, `+FIRE` (authentic `F:1` start), `SPEED`, `BOMB KICK`, `REMOTE DETONATOR` (6s timed fuse + live countdown), `PIERCE FIRE`, and rare transferable `SKULL` curses!
- **High-Contrast Mid-Tone Arena Floors & Bomb Rings**: Tailored bright arena floors across all 6 themes, rim-lit 3D bombs with floor rings & blast-cross telegraphs, and Player 1 tile reticle.

### 03. ISOMETRIC ARKANOID
- **Authentic 1986 Taito Arcade Tribute**: Pilot the Vaus spacecraft across 12 classic 11-column rounds in tilted 3D isometric perspective (`VIEW: TILT` / `VIEW: ISO`), catch all 7 original capsules (`S`, `C`, `E`, `L`, `D`, `B`, `P`), battle geometric enemies, and escape through the Break Warp!
- Includes desktop mouse/keyboard controls, mobile/iPad bottom Glide Pad + Launch/Fire button, 17 CC0 WAV sound effects, and a one-click **`← ARCADE MENU`** button to return to the portal anytime.

### 08. MARBLE MADNESS
- **Faithful 1984 Atari Games Isometric Tribute**: Race across all **6 iconic Escher courses** (**Practice**, **Beginner**, **Intermediate**, **Aerial**, **Silly**, and **Ultimate**) with authentic countdown timer carryover, glossy quaternion-spinning 3D marbles, projected contact shadows, and dynamic 3D hazards (undulating floor waves, acid pools, steelies, marble munchers, hopping slinkies, sweeping piston hammers, catapult leaps, vacuum funnels, pinball bumpers, and vanishing bridges).
- **1P Classic & VS AI Red Marble Race**: Play solo against the clock or race an AI Red Marble for the **1st-Place +5s & +1,500 pt bonus**.
- **Hybrid Trackball Controls & YM2151-Inspired FM Audio**: Drag/flick mouse trackball (with optional `L` pointer lock), screen-aligned Arrows/WASD, Touch Virtual Trackball Pad on iPad/Phone, and Gamepad analog + dual-rumble, paired with 6 original FM-synth course themes, velocity-mapped rolling hum, and crisp procedural arcade SFX.

### 09. SPACE INVADERS
- **Hyper-Polished Tilted Isometric 3D Tribute**: Uses Arkanoid's signature player-tilted 3D perspective (`V` toggles `TILT` / `ISO` angle) over an orbital chrome-railed battle deck with 3D starfield parallax.
- **Authentic 1978 Taito Mechanics in Full 3D**: 55 sculpted 2-frame 3D voxel invaders (Squid `30`, Crab `20`, Octopus `10`), 4 destructible 3D emerald voxel bunker shields that erode brick-by-brick, Mystery UFO saucer with the authentic 15-shot score table, 3 distinct alien bolt types (Rolling, Plunger, Squiggly) with mid-air interception, and the escalating 4-note heartbeat march bass.

### Shared Features Across Both Games
- **6 Thematic 3D Maze Worlds**: Automatically progress across stages or cycle live anytime (`T` / `X` / `THEME`): **Neon Arcade**, **Brick World (LEGO)** with embossed 3D studs, **Arctic Snow**, **Jungle Temple**, **Cyber Station (Sci-Fi)**, and **Lava Fortress (Volcano)**.
- **Cross-Platform Controls**: Keyboard (Arrows/WASD), Touch (Swipe/Drag + Quick Tap + Virtual Joystick & Action Buttons), and Plug-and-Play Gamepad / Joystick with dual-rumble haptics.
- **Clean Classic Arcade HUD**: Centered score, high score, level/round, lives, and silent live attract demos on every game.

## Run Locally

No build step or Node.js required:
- **Windows**: Double-click `play.bat` or run `powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8080 -OpenBrowser`
- **Any OS**: Serve with any static HTTP server and open `http://localhost:8080/`.

## Credits & Licenses

See [CREDITS.md](CREDITS.md) for Three.js (MIT) and CC0 retro audio credits.
