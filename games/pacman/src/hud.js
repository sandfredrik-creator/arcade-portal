import { GAME_STATE, getFruitForLevel } from './constants.js';
import { notifyMuteSync } from '../../../shared/bridge/cabinetBridge.js';

export class HudController {
  constructor(engine, scene, sound, input, onReturnMenu) {
    this.engine = engine;
    this.scene = scene;
    this.sound = sound;
    this.input = input;
    this.onReturnMenu = onReturnMenu;
    this.abortController = new AbortController();
    this.signal = this.abortController.signal;

    this.scoreEl = document.getElementById('hud-score');
    this.highScoreEl = document.getElementById('hud-highscore');
    this.levelEl = document.getElementById('hud-level');
    this.livesEl = document.getElementById('hud-lives');
    this.fruitsEl = document.getElementById('hud-fruits');
    this.frightWrapEl = document.getElementById('fright-bar-wrap');
    this.frightFillEl = document.getElementById('fright-bar-fill');
    this.bannerEl = document.getElementById('center-banner');

    this.btnMenu = document.getElementById('btn-arcade-menu');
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
    const opts = { signal: this.signal };
    const startBtn = document.getElementById('btn-play');
    const restartBtn = document.getElementById('btn-restart');
    const resumeBtn = document.getElementById('btn-resume');
    const pauseRestartBtn = document.getElementById('btn-pause-restart');
    const pauseMenuBtn = document.getElementById('btn-pause-menu');
    const gameoverMenuBtn = document.getElementById('btn-gameover-menu');

    this.btnMenu?.addEventListener('click', () => {
      this.btnMenu.blur();
      this.sound.playUiClick();
      this.onReturnMenu?.();
    }, opts);
    pauseMenuBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.onReturnMenu?.();
    }, opts);
    gameoverMenuBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.onReturnMenu?.();
    }, opts);

    startBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);
    restartBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);
    resumeBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.togglePause();
    }, opts);
    pauseRestartBtn?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);

    this.btnCam?.addEventListener('click', () => {
      this.btnCam.blur();
      this.sound.playUiClick();
      this.cycleCamera();
    }, opts);

    this.btnTheme?.addEventListener('click', () => {
      this.btnTheme.blur();
      this.sound.playUiClick();
      this.cycleTheme();
    }, opts);

    this.btnMute?.addEventListener('click', () => {
      this.btnMute.blur();
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      notifyMuteSync(muted);
      this.updateMuteButton(muted);
    }, opts);

    this.btnStick?.addEventListener('click', () => {
      this.btnStick.blur();
      this.sound.playUiClick();
      const visible = this.input.toggleVirtualJoystick();
      this.btnStick.classList.toggle('active', visible);
    }, opts);

    this.btnPause?.addEventListener('click', () => {
      this.btnPause.blur();
      this.sound.unlock();
      this.engine.togglePause();
    }, opts);
  }

  dispose() {
    this.abortController.abort();
    this.titleOverlay?.classList.add('hidden');
    this.pauseOverlay?.classList.add('hidden');
    this.gameoverOverlay?.classList.add('hidden');
    this.bannerEl?.classList.add('hidden');
    this.frightWrapEl?.classList.add('hidden');
    this.btnStick?.classList.remove('active');
    this.btnMute?.classList.remove('muted');
  }

  cycleCamera() {
    const mode = this.scene.cycleCameraMode();
    if (this.btnCam) {
      this.btnCam.textContent = mode.label;
    }
  }

  cycleTheme() {
    const { label } = this.scene.cycleThemeMode();
    if (this.btnTheme) {
      this.btnTheme.textContent = label;
    }
  }

  updateThemeButton() {
    if (this.btnTheme) {
      this.btnTheme.textContent = this.scene.getThemeLabel();
    }
  }

  updateMuteButton(muted) {
    if (this.btnMute) {
      this.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
      this.btnMute.classList.toggle('muted', muted);
    }
  }

  setGamepadStatus(connected, label) {
    if (!this.gamepadBadge) return;
    this.gamepadBadge.classList.toggle('hidden', !connected);
    if (connected) {
      this.gamepadBadge.title = label || 'PAD';
      this.gamepadBadge.textContent = label || 'PAD';
    }
  }

  syncStaticDisplays() {
    const mode = this.scene.getCameraMode();
    if (this.btnCam) this.btnCam.textContent = mode.label;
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
    if (this.levelEl) this.levelEl.textContent = String(e.level).padStart(2, '0');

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

    // Center Arcade Banner ("READY!" + active theme, "STAGE CLEAR")
    if (this.bannerEl) {
      const themeName = this.scene.getActiveTheme()?.name || 'NEON ARCADE';
      if (e.state === GAME_STATE.READY) {
        this.bannerEl.innerHTML = `READY!<span class="banner-sub">${themeName}</span>`;
        this.bannerEl.className = 'center-banner ready';
      } else if (e.state === GAME_STATE.LEVEL_CLEAR) {
        this.bannerEl.innerHTML = `STAGE ${e.level} CLEAR`;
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
  }
}
