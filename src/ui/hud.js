import { GAME_STATE, getFruitForLevel } from '../game/constants.js';
import { GHOST_STATE } from '../game/ghosts.js';

export class HudController {
  constructor(engine, scene, sound, input) {
    this.engine = engine;
    this.scene = scene;
    this.sound = sound;
    this.input = input;

    this.scoreEl = document.getElementById('hud-score');
    this.highScoreEl = document.getElementById('hud-highscore');
    this.levelEl = document.getElementById('hud-level');
    this.livesEl = document.getElementById('hud-lives');
    this.fruitsEl = document.getElementById('hud-fruits');
    this.frightWrapEl = document.getElementById('fright-bar-wrap');
    this.frightFillEl = document.getElementById('fright-bar-fill');
    this.bannerEl = document.getElementById('center-banner');
    this.dangerVignetteEl = document.getElementById('danger-vignette');

    this.btnCam = document.getElementById('btn-camera');
    this.btnTheme = document.getElementById('btn-theme');
    this.btnMute = document.getElementById('btn-mute');
    this.btnStick = document.getElementById('btn-stick');
    this.btnPause = document.getElementById('btn-pause');
    this.gamepadBadge = document.getElementById('gamepad-badge');

    this.titleOverlay = document.getElementById('overlay-title');
    this.pauseOverlay = document.getElementById('overlay-pause');
    this.gameoverOverlay = document.getElementById('overlay-gameover');
    this.finalScoreEl = document.getElementById('final-score');
    this.finalHighEl = document.getElementById('final-highscore');

    this.lastRenderedLives = -1;
    this.lastRenderedLevel = -1;

    this.bindButtons();
    this.syncStaticDisplays();
  }

  bindButtons() {
    const startBtn = document.getElementById('btn-play');
    const restartBtn = document.getElementById('btn-restart');
    const resumeBtn = document.getElementById('btn-resume');
    const pauseRestartBtn = document.getElementById('btn-pause-restart');

    startBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    });
    restartBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    });
    resumeBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.togglePause();
    });
    pauseRestartBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    });

    this.btnCam?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.cycleCamera();
    });

    this.btnTheme?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.cycleTheme();
    });

    this.btnMute?.addEventListener('click', () => {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.updateMuteButton(muted);
    });

    this.btnStick?.addEventListener('click', () => {
      this.sound.playUiClick();
      const visible = this.input.toggleVirtualJoystick();
      this.btnStick.classList.toggle('active', visible);
    });

    this.btnPause?.addEventListener('click', () => {
      this.sound.unlock();
      this.engine.togglePause();
    });
  }

  cycleCamera() {
    const mode = this.scene.cycleCameraMode();
    if (this.btnCam) {
      this.btnCam.textContent = `CAM: ${mode.label}`;
    }
  }

  cycleTheme() {
    const { label } = this.scene.cycleThemeMode();
    if (this.btnTheme) {
      this.btnTheme.textContent = `THEME: ${label}`;
    }
  }

  updateThemeButton() {
    if (this.btnTheme) {
      this.btnTheme.textContent = `THEME: ${this.scene.getThemeLabel()}`;
    }
  }

  updateMuteButton(muted) {
    if (this.btnMute) {
      this.btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
      this.btnMute.classList.toggle('muted', muted);
    }
  }

  setGamepadStatus(connected, name) {
    if (!this.gamepadBadge) return;
    this.gamepadBadge.classList.toggle('hidden', !connected);
    if (connected) {
      const short = name.length > 18 ? `${name.slice(0, 16)}…` : name;
      this.gamepadBadge.title = name;
      this.gamepadBadge.textContent = `🎮 ${short || 'PAD READY'}`;
    }
  }

  syncStaticDisplays() {
    const mode = this.scene.getCameraMode();
    if (this.btnCam) this.btnCam.textContent = `CAM: ${mode.label}`;
    this.updateThemeButton();
    this.updateMuteButton(this.sound.muted);
  }

  renderLives(lives) {
    if (this.lastRenderedLives === lives || !this.livesEl) return;
    this.lastRenderedLives = lives;
    this.livesEl.innerHTML = '';
    const iconUrl = this.scene.sprites.lifeIconDataUrl;
    const count = Math.max(0, Math.min(lives, 6));
    for (let i = 0; i < count; i++) {
      const img = document.createElement('img');
      img.src = iconUrl;
      img.alt = 'Life';
      img.className = 'life-icon';
      this.livesEl.appendChild(img);
    }
  }

  renderFruitStrip(level) {
    if (this.lastRenderedLevel === level || !this.fruitsEl) return;
    this.lastRenderedLevel = level;
    this.fruitsEl.innerHTML = '';
    const startLvl = Math.max(1, level - 4);
    for (let lv = startLvl; lv <= level; lv++) {
      const f = getFruitForLevel(lv);
      const url = this.scene.sprites.fruitIcons[f.id];
      if (!url) continue;
      const img = document.createElement('img');
      img.src = url;
      img.alt = f.name;
      img.title = `Stage ${lv}: ${f.name} (${f.points} pts)`;
      img.className = 'fruit-icon' + (lv === level ? ' current' : '');
      this.fruitsEl.appendChild(img);
    }
  }

  update() {
    const e = this.engine;

    if (this.scoreEl) this.scoreEl.textContent = String(e.score).padStart(6, '0');
    if (this.highScoreEl) this.highScoreEl.textContent = String(e.highScore).padStart(6, '0');
    if (this.levelEl) this.levelEl.textContent = String(e.level);

    this.renderLives(e.lives);
    this.renderFruitStrip(e.level);
    this.updateThemeButton();

    // Frightened energizer countdown bar
    if (this.frightWrapEl && this.frightFillEl) {
      if (e.frightTimer > 0 && e.frightDuration > 0) {
        this.frightWrapEl.classList.remove('hidden');
        const pct = Math.max(0, Math.min(100, (e.frightTimer / e.frightDuration) * 100));
        this.frightFillEl.style.width = `${pct}%`;
        this.frightFillEl.classList.toggle('flashing', e.isFrightFlashing());
      } else {
        this.frightWrapEl.classList.add('hidden');
      }
    }

    // Center Arcade Banner ("READY!" + active theme, "STAGE CLEAR!")
    if (this.bannerEl) {
      const themeName = this.scene.getActiveTheme()?.name || 'NEON ARCADE';
      if (e.state === GAME_STATE.READY) {
        this.bannerEl.innerHTML = `READY!<span class="banner-sub">STAGE ${e.level} • ${themeName}</span>`;
        this.bannerEl.className = 'center-banner ready';
      } else if (e.state === GAME_STATE.LEVEL_CLEAR) {
        this.bannerEl.innerHTML = `STAGE ${e.level} CLEAR!<span class="banner-sub">NEXT WORLD LOADING...</span>`;
        this.bannerEl.className = 'center-banner clear';
      } else {
        this.bannerEl.className = 'center-banner hidden';
      }
    }

    // Overlays
    this.titleOverlay?.classList.toggle('hidden', e.state !== GAME_STATE.TITLE);
    this.pauseOverlay?.classList.toggle('hidden', e.state !== GAME_STATE.PAUSED);
    this.gameoverOverlay?.classList.toggle('hidden', e.state !== GAME_STATE.GAME_OVER);

    if (e.state === GAME_STATE.GAME_OVER) {
      if (this.finalScoreEl) this.finalScoreEl.textContent = String(e.score).padStart(6, '0');
      if (this.finalHighEl) this.finalHighEl.textContent = String(e.highScore).padStart(6, '0');
    }

    // Subtle Red Proximity Danger Vignette when an ACTIVE ghost gets within 4.5 tiles!
    if (this.dangerVignetteEl) {
      if (e.state === GAME_STATE.PLAYING) {
        let closest = Infinity;
        for (const g of e.ghosts) {
          if (g.state !== GHOST_STATE.ACTIVE) continue;
          const d = Math.hypot(g.x - e.pacman.x, g.y - e.pacman.y);
          if (d < closest) closest = d;
        }
        const danger = closest < 4.5 ? Math.max(0, (4.5 - closest) / 3.5) : 0;
        this.dangerVignetteEl.style.opacity = String(Math.min(0.82, danger * 0.85));
      } else {
        this.dangerVignetteEl.style.opacity = '0';
      }
    }
  }
}
