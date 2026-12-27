# Credits & Open-Source Licenses

## 3D Engine
- **Three.js (r170)** — MIT License  
  https://threejs.org/

## Sound Effects
- **The Essential Retro Video Game Sound Effects Collection (512 sounds)** by **Juhani Junkala (SubspaceAudio)**  
  License: **CC0 1.0 Universal (Public Domain)**  
  Source: https://opengameart.org/content/512-sound-effects-8-bit-style  
  Curated `.wav` cues bundled in `assets/sfx/` (`power_pellet.wav`, `eat_ghost.wav`, `eat_fruit.wav`, `extra_life.wav`, `level_clear.wav`, `warp.wav`, `pause_in.wav`, `pause_out.wav`, `menu_select.wav`, `death_hit.wav`, `blip_a.wav`, `blip_b.wav`, `jump.wav`, `land.wav`, `bomb_place.wav`, `bomb_explode.wav`, `bomb_chain.wav`, `powerup_pick.wav`, `skull_curse.wav`, `round_win.wav`), paired with procedural Web Audio arcade synthesis.
- **Kenney — Interface Sounds & Impact Sounds**  
  License: **CC0 1.0 Universal (Public Domain)**  
  Sources: https://kenney.nl/assets/interface-sounds and https://kenney.nl/assets/impact-sounds (lossless `.wav` mirrors via `Calinou/kenney-interface-sounds` and `link-skip-python/Grim-town-alpha`)  
  Used in Arkanoid for `brick.wav` (`glass_005.wav`), `silver.wav` (`impactMetal_medium_001.wav`), `gold.wav` (`impactMetal_heavy_001.wav`), `paddle.wav` (`impactWood_medium_001.wav`), and `wall.wav` (`impactGeneric_light_001.wav`).
- **Kenney — Sci-Fi Sounds**  
  License: **CC0 1.0 Universal (Public Domain)**  
  Source: https://kenney.nl/assets/sci-fi-sounds (lossless `.wav` mirror via `Dante3830/Stella`)  
  Used in Missile Command alongside Kenney Interface Sounds (`games/missile/assets/sfx/`): `launch.wav` (`thrusterFire_000.wav`), `explode_abm.wav` (`explosionCrunch_000.wav`), `kill_missile.wav` (`explosionCrunch_004.wav`), `city_hit.wav` (`lowFrequency_explosion_000.wav`), `smart_alert.wav` (`forceField_001.wav`), `bomber_hum.wav` (`spaceEngineSmall_002.wav`), `silo_hatch.wav` (`doorOpen_001.wav`), `empty_click.wav` (`error_004.wav`), `tally_missile.wav` (`glass_005.wav`), `tally_city.wav` (`confirmation_002.wav`), and `bonus_city.wav` (`maximize_006.wav`).
- **Versilian Community Sample Library (VCSL) — Studio Percussion Idiophones**  
  License: **CC0 1.0 Universal (Public Domain)**  
  Source: https://github.com/sgossner/VCSL  
  Used in 8-Ball Billiards (`games/billiards/assets/sfx/`) alongside **Kenney Impact Sounds & Interface Sounds (CC0 1.0)**: `ball_hit_1.wav` (`Claves1_Hit_v2_rr1_Mid.wav`), `ball_hit_2.wav` (`Claves2_Hit_v2_rr1_Mid.wav`), `ball_hit_3.wav` (`Claves2_Hit_v3_rr1_Mid.wav`), `cue_tip.wav` (`wood_click_mp.wav`), `cue_strike.wav` (`impactWood_light_002.wav`), `cushion.wav` (`impactSoft_heavy_002.wav`), `pocket_drop.wav` (`impactWood_heavy_001.wav`), `pocket_jaw.wav` (`impactSoft_medium_001.wav`), `ball_soft.wav` (`impactGeneric_light_002.wav`), `chalk.wav` (`scratch_001.wav`), `foul.wav` (`drop_002.wav`), and `win.wav` (`confirmation_002.wav`).
- **Bowling Ball Rolling & Strike Recordings (OpenGameArt / Freesound)**  
  - `qubodup-bowling-roll` (**qubodup**, **CC0 1.0 Public Domain** — https://opengameart.org/content/bowling-ball-rolling) used as `bowl_roll.ogg`
  - `juskiddink-bowling-strike` (**juskiddink** & **qubodup**, **CC-BY-SA 3.0** via Freesound #82358 & #82359 — https://opengameart.org/content/bowling-strike-hit) used as `bowling_strike_0..2.wav`
- **Kenney Impact Sounds + Wyzowl sfx-kit + Lavender CC0 Wood-Metal SFX**  
  License: **CC0 1.0 Universal (Public Domain)**  
  Sources: https://github.com/Boyquotes/kenney-impact-sounds-for-godot and https://github.com/Robj1925/free-sfx-library  
  Used in **Bowling Pro 3D** (`games/bowling/assets/sfx/`): secondary pin scatter (`pin_heavy_0..2.ogg`, `pin_med_0..2.ogg`, `pin_fall_0..2.ogg`), maple lane drop/gutter (`ball_drop.wav`, `gutter_thud.wav`), pinsetter sweep (`pinsetter_latch.wav`, `pinsetter_sweep.wav`), and celebratory/comic alley screen cues (`applause_big.wav`, `fireworks.wav`, `confetti.wav`, `strike_fanfare.wav`, `spare_sparkle.wav`, `fail_deflate.wav`, `fail_wobble.wav`).

## Sprites & Game Engine
- Custom high-resolution procedural sprite library and classic 1980 arcade rules engine written specifically for **ISO PAC-MAN 3D**.
