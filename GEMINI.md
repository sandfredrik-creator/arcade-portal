---
description: Workflow and cabinet invariants for the ISO ARCADE 3D portal repository.
---

# ISO ARCADE 3D — Workspace Rules

- **Git Workflow:** After completing and verifying changes in this repository, always stage, commit with a clear message, and push to `origin main`. Never force-push.
- **Build Stamp:** Before committing code changes, refresh `BUILD_TIMESTAMP` in `shared/buildInfo.js` to the current local `YYYY-MM-DD HH:MM`. Keep the stamp mounted above the cabinet bezel (`z-index: 62`) so the dark corner vignette does not obscure it.
- **Cabinet Defaults & UI Invariants:**
  - CRT scanlines default to **OFF** (`iso_arcade_crt_v1` unset → `false`).
  - Arkanoid background music defaults to **OFF** (`iso_arkanoid_music_v1` unset → muted) and stays isolated from the portal's global `CABINET_MUSIC` broadcast.
  - Keep attract screens free of level/round/wave selector buttons (games start at level/round/wave `1`).
