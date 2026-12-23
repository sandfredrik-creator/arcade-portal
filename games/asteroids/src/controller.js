import { AST_STATE } from './constants.js';
import { AsteroidsEngine } from './engine.js';
import { AsteroidsScene } from './scene.js';
import { AsteroidsSoundManager } from './sound.js';
import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';
import { notifyMusicSync, notifyMuteSync } from '../../../shared/bridge/cabinetBridge.js';

const SHIP_LIFE_SVG = `<svg class="ship-life-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2 21,20 12,16 3,20" fill="#f0f6ff" stroke="#e85cff" stroke-width="1.6"/></svg>`;

export class AsteroidsGameController {
  constructor(container, onReturnMenu, options = {}) {
    this.container = container;
    this.onReturnMenu = onReturnMenu;
    this.isIdleDemo = Boolean(options.isIdleDemo);
    this.demoElapsed = 0;
    this.demoMaxSeconds = options.maxDemoSeconds || 32;
    this.disposed = false;
    this.rafId = null;
    this.abortController = new AbortController();
    this.signal = this.abortController.signal;

    // Configure shared cabinet HUD for Asteroids
    document.getElementById('hud-top')?.classList.remove('hidden');
    document.getElementById('minimap-panel')?.classList.add('hidden');
    document.getElementById('fright-bar-wrap')?.classList.add('hidden');
    document.getElementById('bm-stats-bar')?.classList.add('hidden');
    document.getElementById('bm-attract-ai')?.classList.add('hidden');

    const titleEl = document.getElementById('attract-title');
    if (titleEl) titleEl.textContent = 'ASTEROIDS';
    const promptEl = document.getElementById('btn-play');
    if (promptEl) promptEl.textContent = this.isIdleDemo ? 'DEMO · PRESS START' : 'PRESS START';
    const hintsEl = document.getElementById('attract-hints');
    if (hintsEl) hintsEl.textContent = '';

    const levelLbl = document.getElementById('hud-level-label');
    if (levelLbl) levelLbl.textContent = 'WAVE';

    this.fireBtnEl = document.getElementById('btn-jump-touch');
    this.hypBtnEl = document.getElementById('btn-detonate-touch');
    if (this.fireBtnEl) this.fireBtnEl.textContent = 'FIRE';
    if (this.hypBtnEl) this.hypBtnEl.textContent = 'HYP';

    this.engine = new AsteroidsEngine();
    this.scene = new AsteroidsScene(container, this.engine);
    this.sound = new AsteroidsSoundManager(this.engine);
    window.__arcadeMusic = this.sound.music;

    if (this.isIdleDemo) {
      this.engine.on('demoEnded', () => {
        if (!this.disposed) this.onReturnMenu?.();
      });
    }

    // Input state
    this.keys = { left: false, right: false, thrust: false, fire: false };
    this.gamepadPoller = new GamepadPoller();
    this.joystickVisible = false;
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyTurn = 0;
    this.joyThrust = false;
    this.touchFireHeld = false;
    this.joyBaseEl = document.getElementById('virtual-joystick');
    this.joyKnobEl = document.getElementById('joystick-knob');

    // HUD refs
    this.scoreEl = document.getElementById('hud-score');
    this.highScoreEl = document.getElementById('hud-highscore');
    this.levelEl = document.getElementById('hud-level');
    this.livesEl = document.getElementById('hud-lives');
    this.fruitsEl = document.getElementById('hud-fruits');
    this.bannerEl = document.getElementById('center-banner');
    this.titleOverlay = document.getElementById('overlay-title');
    this.pauseOverlay = document.getElementById('overlay-pause');
    this.gameoverOverlay = document.getElementById('overlay-gameover');
    this.finalScoreEl = document.getElementById('final-score');
    this.finalHighEl = document.getElementById('final-highscore');
    this.gameoverTitleEl = document.getElementById('gameover-heading');

    this.btnMenu = document.getElementById('btn-arcade-menu');
    this.btnTheme = document.getElementById('btn-theme');
    this.btnCam = document.getElementById('btn-camera');
    this.btnStick = document.getElementById('btn-stick');
    this.btnMusic = document.getElementById('btn-music');
    this.btnMute = document.getElementById('btn-mute');
    this.btnPause = document.getElementById('btn-pause');
    this.gamepadBadge = document.getElementById('gamepad-badge');

    this.lastRenderedLives = -1;

    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouch && !this.isIdleDemo) {
      this.toggleVirtualJoystick(true);
    }

    this.bindButtons();
    this.bindInputs();
    this.bindHaptics();
    this.syncButtons();

    this.onResize = () => this.scene.resize();
    window.addEventListener('resize', this.onResize, { signal: this.signal });
    window.addEventListener('orientationchange', this.onResize, { signal: this.signal });

    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  syncButtons() {
    if (this.btnCam) this.btnCam.textContent = this.scene.getCameraMode().label;
    if (this.btnTheme) this.btnTheme.textContent = this.scene.getThemeLabel();
    if (this.btnMusic) {
      this.btnMusic.textContent = this.sound.musicMuted ? 'BGM OFF' : 'BGM ON';
      this.btnMusic.classList.toggle('muted', this.sound.musicMuted);
    }
    if (this.btnMute) {
      this.btnMute.textContent = this.sound.muted ? 'SFX OFF' : 'SFX ON';
      this.btnMute.classList.toggle('muted', this.sound.muted);
    }
  }

  toggleVirtualJoystick(force = null) {
    this.joystickVisible = force !== null ? force : !this.joystickVisible;
    this.joyBaseEl?.classList.toggle('hidden', !this.joystickVisible);
    this.btnStick?.classList.toggle('active', this.joystickVisible);
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const showBtns = this.joystickVisible || isTouch;
    this.fireBtnEl?.classList.toggle('hidden', !showBtns);
    this.hypBtnEl?.classList.toggle('hidden', !showBtns);
  }

  bindButtons() {
    const opts = { signal: this.signal };

    this.btnMenu?.addEventListener('click', () => {
      this.btnMenu.blur();
      this.sound.playUiClick();
      this.onReturnMenu?.();
    }, opts);
    document.getElementById('btn-pause-menu')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.onReturnMenu?.();
    }, opts);
    document.getElementById('btn-gameover-menu')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.onReturnMenu?.();
    }, opts);

    document.getElementById('btn-play')?.addEventListener('click', () => {
      if (this.isIdleDemo) { this.onReturnMenu?.(); return; }
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);

    document.getElementById('btn-restart')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);

    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.togglePause();
    }, opts);

    document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);

    this.btnTheme?.addEventListener('click', () => {
      this.btnTheme.blur();
      this.sound.playUiClick();
      this.scene.cycleThemeMode();
      this.syncButtons();
    }, opts);

    this.btnCam?.addEventListener('click', () => {
      this.btnCam.blur();
      this.sound.playUiClick();
      this.scene.cycleCameraMode();
      this.syncButtons();
    }, opts);

    this.btnMusic?.addEventListener('click', () => {
      this.btnMusic.blur();
      this.sound.unlock();
      notifyMusicSync(this.sound.toggleMusic());
      this.syncButtons();
    }, opts);

    this.btnMute?.addEventListener('click', () => {
      this.btnMute.blur();
      this.sound.unlock();
      notifyMuteSync(this.sound.toggleMute());
      this.syncButtons();
    }, opts);

    this.btnStick?.addEventListener('click', () => {
      this.btnStick.blur();
      this.sound.playUiClick();
      this.toggleVirtualJoystick();
    }, opts);

    this.btnPause?.addEventListener('click', () => {
      this.btnPause.blur();
      this.sound.unlock();
      this.engine.togglePause();
    }, opts);
  }

  bindInputs() {
    const opts = { signal: this.signal };

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }

      if (this.engine.state === AST_STATE.ATTRACT) {
        if (this.isIdleDemo) {
          this.onReturnMenu?.();
          return;
        }
        if (k === 'c') { this.sound.playUiClick(); this.scene.cycleCameraMode(); this.syncButtons(); return; }
        if (k === 't') { this.sound.playUiClick(); this.scene.cycleThemeMode(); this.syncButtons(); return; }
        if (k === 'm') { this.sound.unlock(); this.sound.toggleMusic(); this.syncButtons(); return; }
        if (k === 'n') { this.sound.unlock(); this.sound.toggleMute(); this.syncButtons(); return; }
        if (k === 'j') { this.toggleVirtualJoystick(); return; }
        if (k === 'g') return;
        if (k === 'escape') { this.sound.playUiClick(); this.onReturnMenu?.(); return; }
        if (!['shift', 'control', 'alt', 'meta'].includes(k)) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        }
        return;
      }

      this.sound.unlock();

      if (k === 'arrowleft' || k === 'a') this.keys.left = true;
      else if (k === 'arrowright' || k === 'd') this.keys.right = true;
      else if (k === 'arrowup' || k === 'w') this.keys.thrust = true;
      else if (k === ' ' || k === 'z') {
        if (this.engine.state === AST_STATE.GAME_OVER && this.engine.endScreenLockTimer <= 0 && !e.repeat) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        } else if (this.engine.state === AST_STATE.PAUSED && !e.repeat) {
          this.engine.togglePause();
        } else {
          this.keys.fire = true;
        }
      } else if ((k === 'arrowdown' || k === 's' || k === 'shift' || k === 'e') && !e.repeat) {
        this.engine.input.hyperspace = true;
      } else if ((k === 'p' || k === 'escape') && !e.repeat) {
        this.engine.togglePause();
      } else if (k === 'c' && !e.repeat) {
        this.sound.playUiClick();
        this.scene.cycleCameraMode();
        this.syncButtons();
      } else if (k === 't' && !e.repeat) {
        this.sound.playUiClick();
        this.scene.cycleThemeMode();
        this.syncButtons();
      } else if (k === 'm' && !e.repeat) {
        this.sound.toggleMusic();
        this.syncButtons();
      } else if (k === 'n' && !e.repeat) {
        this.sound.toggleMute();
        this.syncButtons();
      } else if (k === 'j' && !e.repeat) {
        this.toggleVirtualJoystick();
      } else if (k === 'enter' && !e.repeat) {
        if (this.engine.state === AST_STATE.GAME_OVER && this.engine.endScreenLockTimer <= 0) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        } else if (this.engine.state === AST_STATE.PAUSED) {
          this.engine.togglePause();
        }
      }
    }, { passive: false, signal: this.signal });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') this.keys.left = false;
      else if (k === 'arrowright' || k === 'd') this.keys.right = false;
      else if (k === 'arrowup' || k === 'w') this.keys.thrust = false;
      else if (k === ' ' || k === 'z') this.keys.fire = false;
    }, opts);

    window.addEventListener('blur', () => {
      this.keys.left = false;
      this.keys.right = false;
      this.keys.thrust = false;
      this.keys.fire = false;
      this.joyTurn = 0;
      this.joyThrust = false;
      this.touchFireHeld = false;
    }, opts);

    // Click / tap on canvas starts from attract or interrupts idle demo
    const surface = document.getElementById('canvas-container');
    surface?.addEventListener('pointerdown', (e) => {
      if (this.isIdleDemo) {
        this.onReturnMenu?.();
        return;
      }
      if (this.engine.state === AST_STATE.ATTRACT) {
        this.sound.playUiClick();
        this.engine.startNewGame();
      }
    }, opts);

    // Virtual Joystick (left/right steers rotation, pushing up engages thrust!)
    const handleStick = (clientX, clientY) => {
      if (!this.joyBaseEl || !this.joyKnobEl) return;
      const rect = this.joyBaseEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.34;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);
      this.joyKnobEl.style.transform = `translate(calc(-50% + ${Math.cos(angle) * clamped}px), calc(-50% + ${Math.sin(angle) * clamped}px))`;

      const nx = clamped > 10 ? (Math.cos(angle) * clamped) / maxR : 0;
      const ny = clamped > 10 ? (Math.sin(angle) * clamped) / maxR : 0;
      this.joyTurn = Math.abs(nx) > 0.2 ? nx : 0;
      this.joyThrust = ny < -0.32;
    };

    const resetStick = () => {
      this.joyActive = false;
      this.joyTouchId = null;
      this.joyTurn = 0;
      this.joyThrust = false;
      if (this.joyKnobEl) this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
    };

    this.joyBaseEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      if (this.engine.state === AST_STATE.ATTRACT) {
        if (this.isIdleDemo) { this.onReturnMenu?.(); return; }
        this.engine.startNewGame();
        return;
      }
      this.joyActive = true;
      this.joyTouchId = e.pointerId;
      this.joyBaseEl.setPointerCapture(e.pointerId);
      handleStick(e.clientX, e.clientY);
    }, { passive: false, signal: this.signal });

    this.joyBaseEl?.addEventListener('pointermove', (e) => {
      if (!this.joyActive || e.pointerId !== this.joyTouchId) return;
      e.preventDefault();
      handleStick(e.clientX, e.clientY);
    }, { passive: false, signal: this.signal });

    this.joyBaseEl?.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.joyTouchId) resetStick();
    }, opts);
    this.joyBaseEl?.addEventListener('pointercancel', resetStick, opts);

    // Floating FIRE & HYP touch buttons
    this.fireBtnEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      if (this.engine.state === AST_STATE.ATTRACT) {
        this.engine.startNewGame();
        return;
      }
      this.touchFireHeld = true;
      this.engine.triggerFire();
    }, { passive: false, signal: this.signal });
    this.fireBtnEl?.addEventListener('pointerup', () => { this.touchFireHeld = false; }, opts);
    this.fireBtnEl?.addEventListener('pointercancel', () => { this.touchFireHeld = false; }, opts);

    this.hypBtnEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      this.engine.input.hyperspace = true;
    }, { passive: false, signal: this.signal });
  }

  bindHaptics() {
    this.engine.on('asteroidDestroyed', ({ isDemo }) => !isDemo && this.rumble(85, 0.22, 0.45));
    this.engine.on('ufoDestroyed', ({ isDemo }) => !isDemo && this.rumble(180, 0.5, 0.75));
    this.engine.on('shipDestroyed', ({ isDemo }) => !isDemo && this.rumble(360, 0.85, 0.7));
  }

  rumble(duration, strong, weak) {
    this.gamepadPoller.rumbleAll(duration, strong, weak);
  }

  pollInputAndGamepads() {
    let left = this.keys.left;
    let right = this.keys.right;
    let thrust = this.keys.thrust || this.joyThrust;
    let fire = this.keys.fire || this.touchFireHeld;
    let analogTurn = this.joyTurn;

    const gp = this.gamepadPoller.poll(1);
    const pad = gp.pads[0];
    if (this.gamepadBadge) {
      this.gamepadBadge.classList.toggle('hidden', gp.count === 0);
      if (gp.count > 0) this.gamepadBadge.textContent = gp.badgeText;
    }

    if (pad) {
      if (this.engine.state === AST_STATE.ATTRACT) {
        if (this.isIdleDemo) {
          if (pad.anyJustPressed()) { this.onReturnMenu?.(); return; }
        } else if (pad.just('y')) {
          this.sound.playUiClick();
          this.scene.cycleCameraMode();
          this.syncButtons();
        } else if (pad.just('x') || pad.just('l1')) {
          this.sound.playUiClick();
          this.scene.cycleThemeMode();
          this.syncButtons();
        } else if (pad.just('select') || pad.just('home') || pad.just('b')) {
          this.sound.playUiClick();
          this.onReturnMenu?.();
          return;
        } else if (pad.just('a') || pad.just('start')) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        }
      } else if (this.engine.state === AST_STATE.PAUSED) {
        if (pad.just('a') || pad.just('start')) {
          this.sound.unlock();
          this.engine.togglePause();
        } else if (pad.just('x')) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        } else if (pad.just('b') || pad.just('select') || pad.just('home')) {
          this.sound.playUiClick();
          this.onReturnMenu?.();
          return;
        }
      } else if (this.engine.state === AST_STATE.GAME_OVER) {
        if (pad.just('a') || pad.just('start')) {
          if (this.engine.endScreenLockTimer <= 0) {
            this.sound.playUiClick();
            this.engine.startNewGame();
          }
        } else if (pad.just('b') || pad.just('select') || pad.just('home')) {
          this.sound.playUiClick();
          this.onReturnMenu?.();
          return;
        }
      } else {
        if (pad.dpad.left) left = true;
        if (pad.dpad.right) right = true;
        if (pad.dpad.up || pad.ly < -0.45 || pad.down('r1') || pad.down('r2')) thrust = true;
        if (pad.down('a')) fire = true;
        if (Math.abs(pad.lx) > 0.22) analogTurn = pad.lx;

        // Edge-triggered Hyperspace (no continuous spam on held D-pad Down!)
        if (pad.just('b') || pad.just('l1') || pad.just('l2') || pad.justDir.down) {
          this.sound.unlock();
          this.engine.input.hyperspace = true;
        }
        if (pad.just('y')) { this.sound.playUiClick(); this.scene.cycleCameraMode(); this.syncButtons(); }
        if (pad.just('x')) { this.sound.playUiClick(); this.scene.cycleThemeMode(); this.syncButtons(); }
        if (pad.just('l3')) { document.getElementById('btn-crt')?.click(); }
        if (pad.just('select')) { this.sound.unlock(); this.sound.toggleMusic(); this.syncButtons(); }
        if (pad.just('r3')) { this.sound.unlock(); this.sound.toggleMute(); this.syncButtons(); }
        if (pad.just('start') || pad.just('home')) {
          this.sound.unlock();
          this.engine.togglePause();
        }
      }
    }

    if (!this.engine.isDemoMode()) {
      this.engine.input.left = left;
      this.engine.input.right = right;
      this.engine.input.thrust = thrust;
      this.engine.input.fire = fire;
      this.engine.input.analogTurn = analogTurn;
    }
  }

  updateHud() {
    const e = this.engine;

    if (this.scoreEl) this.scoreEl.textContent = String(e.score).padStart(6, '0');
    if (this.highScoreEl) this.highScoreEl.textContent = String(e.highScore).padStart(6, '0');
    if (this.levelEl) this.levelEl.textContent = String(e.wave).padStart(2, '0');

    if (this.livesEl && this.lastRenderedLives !== e.lives) {
      this.lastRenderedLives = e.lives;
      this.livesEl.innerHTML = SHIP_LIFE_SVG.repeat(Math.max(0, Math.min(6, e.lives)));
    }

    if (this.fruitsEl) {
      if (e.ufo) {
        this.fruitsEl.innerHTML = `<span class="bm-meta-text" style="color:#ff52e8">UFO</span>`;
      } else if (e.ship.hyperspaceCooldown > 0) {
        this.fruitsEl.innerHTML = `<span class="bm-meta-text" style="color:#9aa8c7">HYP ${Math.ceil(e.ship.hyperspaceCooldown)}s</span>`;
      } else {
        this.fruitsEl.innerHTML = '';
      }
    }

    if (this.bannerEl) {
      const themeName = this.scene.getActiveTheme()?.name || 'NEON SECTOR';
      if (e.state === AST_STATE.WAVE_INTRO) {
        this.bannerEl.innerHTML = `WAVE ${String(e.wave).padStart(2, '0')}<span class="banner-sub">${themeName}</span>`;
        this.bannerEl.className = 'center-banner ready';
      } else {
        this.bannerEl.className = 'center-banner hidden';
      }
    }

    if (this.btnTheme) this.btnTheme.textContent = this.scene.getThemeLabel();

    this.titleOverlay?.classList.toggle('hidden', e.state !== AST_STATE.ATTRACT);
    this.pauseOverlay?.classList.toggle('hidden', e.state !== AST_STATE.PAUSED);
    this.gameoverOverlay?.classList.toggle('hidden', e.state !== AST_STATE.GAME_OVER);

    if (e.state === AST_STATE.GAME_OVER) {
      if (this.gameoverTitleEl) {
        this.gameoverTitleEl.textContent = 'GAME OVER';
        this.gameoverTitleEl.classList.add('danger');
      }
      if (this.finalScoreEl) this.finalScoreEl.textContent = String(e.score).padStart(6, '0');
      if (this.finalHighEl) this.finalHighEl.textContent = String(e.highScore).padStart(6, '0');
    }
  }

  loop(now) {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.isIdleDemo) {
      this.demoElapsed += dt;
      if (this.demoElapsed >= this.demoMaxSeconds) {
        this.onReturnMenu?.();
        return;
      }
    }

    this.pollInputAndGamepads();
    this.engine.update(dt);
    this.sound.update();
    this.scene.update(dt);
    this.updateHud();
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.abortController.abort();
    this.sound.dispose();
    if (window.__arcadeMusic === this.sound.music) delete window.__arcadeMusic;
    this.scene.dispose();
    this.titleOverlay?.classList.add('hidden');
    this.pauseOverlay?.classList.add('hidden');
    this.gameoverOverlay?.classList.add('hidden');
    this.bannerEl?.classList.add('hidden');
    this.joyBaseEl?.classList.add('hidden');
    this.fireBtnEl?.classList.add('hidden');
    this.hypBtnEl?.classList.add('hidden');
    this.btnStick?.classList.remove('active');
    this.btnMute?.classList.remove('muted');
  }
}
