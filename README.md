# ISO PAC-MAN 3D

An isometric 3D WebGL reimagining of the classic 1980 Namco arcade **Pac-Man**, built with Three.js, custom high-resolution arcade sprites, a true 3D articulated Pac-Man, open-source CC0 retro sound effects, and full cross-platform support for **PC, iPad, Phone, and Gamepads/Joysticks**.

**Play Live:** https://sandfredrik-creator.github.io/iso-pacman-3d/

---

## Features

- **Faithful 1980 Arcade Gameplay**
  - Exact 28×31 classic maze (240 regular pellets + 4 power pellets = 244 total), warp tunnel with ghost slowdown, ghost house release order, and the 4 classic no-upward-turn tiles.
  - Authentic Ghost AI personalities (**Blinky** + Cruise Elroy, **Pinky**, **Inky**, and **Clyde**), Scatter/Chase wave timings, 180° reversals, frightened mode with warning flash, and eyes-only retreat.
  - Classic scoring (10/50 pts, 200→400→800→1600 ghost combos with hitstop, bonus fruits at 70 & 170 dots from Cherry to Key, extra life at 10,000 pts, saved High Score).
- **Isometric 3D Visuals & Effects**
  - Seamless beveled neon 3D maze walls, glowing 3D pellets, pulsing power pellets, and shimmering warp-tunnel portals.
  - Full-3D hinged-jaw Pac-Man with sculpted inner mouth cavity, tongue, and directional 3D eyes, alongside full-3D sculpted ghosts with glossy domes, undulating rounded scalloped skirts, directional 3D eyes, 3D frightened zig-zag faces, and floating 3D eyes-only retreat.
  - **6 Thematic 3D Maze Worlds** that progress automatically each stage (or cycle live anytime with `T` / `X` / the HUD `THEME` button): **Neon Arcade**, **Brick World (LEGO)** with embossed 3D studs, **Arctic Snow** with snowdrifts, frosted pines & falling snow, **Jungle Temple** with mossy stone, foliage & fireflies, **Cyber Station (Sci-Fi)** with holographic energy nodes & data sparks, and **Lava Fortress (Volcano)** with magma vents & rising embers.
  - **4 Camera Views** (cycle anytime with `C` / `Y` / `CAM`): **Pac-Mania Close-Up Isometric Follow-Cam** (default), **First-Person View (FPV)** down inside towering 3D maze corridors (with FPV-relative steering, mini-map vision cone, and wall-peeking jumps!), **45° Diamond Isometric**, and **Full-Board Overview**.
  - Dynamic colored ghost floor glow pools, live tactical **RADAR** mini-map, buffered turn preview arrow, power-pellet countdown bar, ghost-proximity danger vignette, particle bursts, shockwaves, and arcade stage-clear wall flashing.
- **Playable Everywhere**
  - **Keyboard**: Arrow Keys / WASD, `Space` / `Shift` (Jump Ghosts), `C` (Camera), `J` (Virtual Stick), `M` (Mute), `P` / `Esc` (Pause).
  - **Touch (iPad & Phone)**: Swipe or drag-steer anywhere on screen, quick tap or hit `JUMP` to leap over ghosts, plus toggleable floating **Virtual Arcade Joystick**.
  - **Gamepad / Joystick**: Plug-and-play Web Gamepad API (D-Pad & analog sticks, `A`/`B`/`R1` to jump, `Start` to pause, `Y` for camera, `Select` to mute, plus dual-rumble haptic feedback).
- **Classic Silent Demo Attract Mode**
  - Opens directly into a live, silent AI-piloted demo run on the 3D board until you press any key, tap, or gamepad button to start.
- **Audio**
  - Bundled CC0 `.wav` retro arcade SFX from Juhani Junkala's *Essential Retro Video Game Sound Effects Collection* (works natively on iOS/iPadOS/Android/Desktop), paired with Web Audio procedural synthesis for waka-waka, 4-stage accelerating ghost siren, power-pellet warble, retreating eyes hum, start jingle, and death sweep.

## Run Locally

No Node.js or build step required:

- **Windows**: Double-click `play.bat` or run `powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8080 -OpenBrowser`
- **Any OS**: Serve the folder with any static HTTP server (e.g., `python3 -m http.server 8080` or VS Code Live Server) and open `http://localhost:8080/`.

## Credits & Licenses

See [CREDITS.md](CREDITS.md) for open-source library and CC0 audio credits.
