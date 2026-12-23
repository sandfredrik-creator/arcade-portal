import { BATTLE_WINS_TARGET, BM_DIR, BM_STATE } from './constants.js';
import { BombermanEngine } from './engine.js';
import { BombermanScene } from './scene.js';
import { BombermanSoundManager } from './sound.js';
import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';
import { notifyMusicSync, notifyMuteSync } from '../../../shared/bridge/cabinetBridge.js';

export class BombermanGameController {
  constructor(container, aiCount, onReturnMenu, options = {}) {
    this.container = container;
    this.onReturnMenu = onReturnMenu;
    this.isIdleDemo = Boolean(options.isIdleDemo);
    this.demoElapsed = 0;
    this.demoMaxSeconds = options.maxDemoSeconds || 32;
    this.disposed = false;
    this.rafId = null;
    this.abortController = new AbortController();
    this.signal = this.abortController.signal;

    // Configure shared classic HUD for Bomberman
    document.getElementById('hud-top')?.classList.remove('hidden');
    document.getElementById('minimap-panel')?.classList.add('hidden');
    document.getElementById('fright-bar-wrap')?.classList.add('hidden');
    document.getElementById('bm-stats-bar')?.classList.remove('hidden');
    document.getElementById('bm-attract-ai')?.classList.toggle('hidden', this.isIdleDemo);

    const titleEl = document.getElementById('attract-title');
    if (titleEl) titleEl.innerHTML = 'BOMBERMAN';
    const promptEl = document.getElementById('btn-play');
    if (promptEl) promptEl.textContent = this.isIdleDemo ? 'DEMO · PRESS START' : 'PRESS START';
    const hintsEl = document.getElementById('attract-hints');
    if (hintsEl) {
      hintsEl.textContent = '';
    }
    this.multiSetupEl = document.getElementById('bm-multi-setup');
    this.hintsEl = hintsEl;

    this.jumpBtnEl = document.getElementById('btn-jump-touch');
    this.detBtnEl = document.getElementById('btn-detonate-touch');
    if (this.jumpBtnEl) this.jumpBtnEl.textContent = 'BOMB';

    this.engine = new BombermanEngine(aiCount);
    this.scene = new BombermanScene(container, this.engine);
    if (this.engine.multiMode) {
      this.scene.cameraModeIndex = 0; // Default to full ARENA view in local multiplayer
    }
    this.sound = new BombermanSoundManager(this.engine);
    window.__arcadeMusic = this.sound.music;

    if (this.isIdleDemo) {
      this.engine.on('demoEnded', () => {
        if (!this.disposed) this.onReturnMenu?.();
      });
    }

    // Input state
    this.dirKeyStack = [];
    this.gamepadPoller = new GamepadPoller();
    this.kbFastForward = false;
    this.joystickVisible = false;
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyBaseEl = document.getElementById('virtual-joystick');
    this.joyKnobEl = document.getElementById('joystick-knob');
    this.touchActive = false;
    this.touchId = null;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchStartTime = 0;
    this.touchSwiped = false;
    this.touchAnchorX = 0;
    this.touchAnchorY = 0;
    this.swipeDir = BM_DIR.NONE;
    this.joyDir = BM_DIR.NONE;

    // HUD refs
    this.scoreEl = document.getElementById('hud-score');
    this.highScoreEl = document.getElementById('hud-highscore');
    this.levelEl = document.getElementById('hud-level');
    this.levelLblEl = document.getElementById('hud-level-label');
    this.livesEl = document.getElementById('hud-lives');
    this.fruitsEl = document.getElementById('hud-fruits');
    this.bmStatsEl = document.getElementById('bm-stats-bar');
    this.bannerEl = document.getElementById('center-banner');
    this.titleOverlay = document.getElementById('overlay-title');
    this.pauseOverlay = document.getElementById('overlay-pause');
    this.continueOverlay = document.getElementById('overlay-continue');
    this.continueCountdownEl = document.getElementById('continue-countdown');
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

    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      this.jumpBtnEl?.classList.remove('hidden');
    }

    this.bindButtons();
    this.bindInputs();
    this.bindHaptics();
    this.syncButtons();
    this.syncAiButtons();

    this.onResize = () => this.scene.resize();
    window.addEventListener('resize', this.onResize, { signal: this.signal });
    window.addEventListener('orientationchange', this.onResize, { signal: this.signal });

    this.deathBannerTimer = 0;
    this.lastEliminatedPlayer = null;
    this.engine.on('playerDied', ({ player, isDemo }) => {
      if (!isDemo && player?.isHuman) {
        this.deathBannerTimer = 1.45;
        this.lastEliminatedPlayer = player;
      }
    });
    this.engine.on('boardReset', () => {
      this.deathBannerTimer = 0;
      this.lastEliminatedPlayer = null;
    });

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

  syncAiButtons() {
    const activeKey = this.engine.multiMode ? 'multi' : String(this.engine.aiCount);
    const btns = document.querySelectorAll('#bm-attract-ai [data-ai]');
    btns.forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-ai') === activeKey);
    });

    if (this.multiSetupEl) {
      this.multiSetupEl.classList.toggle('hidden', this.isIdleDemo || !this.engine.multiMode);
    }

    document.querySelectorAll('#bm-multi-mode [data-multi-mode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-multi-mode') === this.engine.multiSubMode);
    });

    document.querySelectorAll('#bm-multi-slots [data-slot]').forEach((b) => {
      const slotId = b.getAttribute('data-slot');
      b.classList.toggle('active', Boolean(this.engine.multiSlots[slotId]));
    });

    if (this.hintsEl) {
      this.hintsEl.textContent = (!this.isIdleDemo && this.engine.multiMode)
        ? 'KB: ARROWS/WASD + SPACE/E · PAD 1 & 2: STICK/DPAD + A/R1 · B/X'
        : '';
    }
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

    document.getElementById('btn-continue-restart')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.startNewGame();
    }, opts);

    document.getElementById('btn-continue-watch')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.engine.chooseWatchRest();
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

    // Inline AI count / Multiplayer selector (SOLO / 1 AI / 2 AI / 3 AI / MULTI)
    document.querySelectorAll('#bm-attract-ai [data-ai]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.sound.playUiClick();
        const raw = btn.getAttribute('data-ai');
        const nextMode = raw === 'multi' ? 'multi' : parseInt(raw, 10);
        this.engine.setModeConfig(nextMode);
        if (nextMode === 'multi') {
          this.scene.cameraModeIndex = 0;
        }
        this.syncButtons();
        this.syncAiButtons();
      }, opts);
    });

    // Multiplayer sub-mode toggle (Battle PvP vs Co-op Monsters)
    document.querySelectorAll('#bm-multi-mode [data-multi-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.sound.playUiClick();
        this.engine.setMultiSubMode(btn.getAttribute('data-multi-mode'));
        this.syncAiButtons();
      }, opts);
    });

    // Multiplayer slot toggles (KB / PAD 1 / PAD 2 / CPU — min 2 active, min 1 human, max 1 CPU)
    document.querySelectorAll('#bm-multi-slots [data-slot]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const changed = this.engine.toggleMultiSlot(btn.getAttribute('data-slot'));
        if (changed) {
          this.sound.playUiClick();
          this.syncAiButtons();
        }
      }, opts);
    });
  }

  toggleVirtualJoystick(force = null) {
    this.joystickVisible = force !== null ? force : !this.joystickVisible;
    this.joyBaseEl?.classList.toggle('hidden', !this.joystickVisible);
    this.btnStick?.classList.toggle('active', this.joystickVisible);
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.jumpBtnEl?.classList.toggle('hidden', !this.joystickVisible && !isTouch);
  }

  keyToDir(k) {
    if (k === 'arrowup' || k === 'w') return BM_DIR.UP;
    if (k === 'arrowdown' || k === 's') return BM_DIR.DOWN;
    if (k === 'arrowleft' || k === 'a') return BM_DIR.LEFT;
    if (k === 'arrowright' || k === 'd') return BM_DIR.RIGHT;
    return BM_DIR.NONE;
  }

  bindInputs() {
    const opts = { signal: this.signal };

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }

      if (this.engine.state === BM_STATE.ATTRACT) {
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
        if (['0', '1', '2', '3'].includes(k)) {
          this.sound.playUiClick();
          this.engine.setModeConfig(parseInt(k, 10));
          this.syncAiButtons();
          return;
        }
        if (k === '4') {
          this.sound.playUiClick();
          this.engine.setModeConfig('multi');
          this.scene.cameraModeIndex = 0;
          this.syncButtons();
          this.syncAiButtons();
          return;
        }
        if (!['shift', 'control', 'alt', 'meta'].includes(k)) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        }
        return;
      }

      this.sound.unlock();
      if (e.repeat) return;

      if (this.engine.state === BM_STATE.CONTINUE_PROMPT) {
        if (this.engine.continueLockTimer <= 0) {
          if (k === 'enter' || k === ' ') {
            this.sound.playUiClick();
            this.engine.startNewGame();
          } else if (k === 'w' || k === 'c' || k === 'escape') {
            this.sound.playUiClick();
            this.engine.chooseWatchRest();
          }
        }
        return;
      }

      const d = this.keyToDir(k);
      if (d !== BM_DIR.NONE) {
        this.dirKeyStack = this.dirKeyStack.filter((item) => item !== d);
        this.dirKeyStack.push(d);
        return;
      }

      if (k === ' ') {
        const allHumansDead = this.engine.players.every((p) => !p.isHuman || !p.alive);
        if (this.engine.state === BM_STATE.GAME_OVER || this.engine.state === BM_STATE.MATCH_OVER) {
          if (this.engine.endScreenLockTimer <= 0) {
            this.sound.playUiClick();
            this.engine.startNewGame();
          }
        } else if (this.engine.state === BM_STATE.PAUSED) {
          this.engine.togglePause();
        } else if (this.engine.isBattleMode() && allHumansDead) {
          this.kbFastForward = true;
          this.engine.spectateFastForward = true;
        } else {
          this.engine.triggerPlayerBomb('p1');
        }
      } else if (k === 'e' || k === 'shift' || k === 'x') {
        this.engine.triggerPlayerRemote('p1');
      } else if (k === 'p' || k === 'escape') {
        this.engine.togglePause();
      } else if (k === 'c') {
        this.sound.playUiClick();
        this.scene.cycleCameraMode();
        this.syncButtons();
      } else if (k === 't') {
        this.sound.playUiClick();
        this.scene.cycleThemeMode();
        this.syncButtons();
      } else if (k === 'm') {
        this.sound.toggleMusic();
        this.syncButtons();
      } else if (k === 'n') {
        this.sound.toggleMute();
        this.syncButtons();
      } else if (k === 'j') {
        this.toggleVirtualJoystick();
      } else if (k === 'enter') {
        if (this.engine.state === BM_STATE.GAME_OVER || this.engine.state === BM_STATE.MATCH_OVER) {
          if (this.engine.endScreenLockTimer <= 0) {
            this.sound.playUiClick();
            this.engine.startNewGame();
          }
        } else if (this.engine.state === BM_STATE.PAUSED) {
          this.engine.togglePause();
        }
      }
    }, { passive: false, signal: this.signal });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === ' ') {
        this.kbFastForward = false;
        this.engine.spectateFastForward = false;
      }
      const d = this.keyToDir(k);
      if (d !== BM_DIR.NONE) {
        this.dirKeyStack = this.dirKeyStack.filter((item) => item !== d);
      }
    }, opts);

    window.addEventListener('blur', () => {
      this.dirKeyStack = [];
      this.swipeDir = BM_DIR.NONE;
      this.joyDir = BM_DIR.NONE;
    }, opts);

    // Touch / click interrupt during idle demo or start during attract
    const surface = document.getElementById('canvas-container');
    surface?.addEventListener('pointerdown', (e) => {
      if (this.isIdleDemo) {
        this.onReturnMenu?.();
        return;
      }
      if (e.pointerType !== 'touch' && this.engine.state === BM_STATE.ATTRACT) {
        this.sound.playUiClick();
        this.engine.startNewGame();
      }
    }, opts);

    surface?.addEventListener('touchstart', (e) => {
      this.sound.unlock();
      if (this.engine.state === BM_STATE.ATTRACT) {
        if (this.isIdleDemo) { this.onReturnMenu?.(); return; }
        this.sound.playUiClick();
        this.engine.startNewGame();
        return;
      }
      if (this.joyActive) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.touchActive = true;
      this.touchId = t.identifier;
      this.touchStartX = t.clientX;
      this.touchStartY = t.clientY;
      this.touchStartTime = performance.now();
      this.touchSwiped = false;
      this.touchAnchorX = t.clientX;
      this.touchAnchorY = t.clientY;
    }, { passive: true, signal: this.signal });

    surface?.addEventListener('touchmove', (e) => {
      if (!this.touchActive) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.touchId) continue;
        e.preventDefault();
        const dx = t.clientX - this.touchAnchorX;
        const dy = t.clientY - this.touchAnchorY;
        if (Math.hypot(dx, dy) >= 14) {
          this.touchSwiped = true;
          this.swipeDir = Math.abs(dx) > Math.abs(dy)
            ? (dx > 0 ? BM_DIR.RIGHT : BM_DIR.LEFT)
            : (dy > 0 ? BM_DIR.DOWN : BM_DIR.UP);
          this.touchAnchorX = t.clientX;
          this.touchAnchorY = t.clientY;
        }
      }
    }, { passive: false, signal: this.signal });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touchId) {
          const elapsed = performance.now() - this.touchStartTime;
          const dist = Math.hypot(t.clientX - this.touchStartX, t.clientY - this.touchStartY);
          if (!this.touchSwiped && dist < 12 && elapsed < 240 && this.engine.state === BM_STATE.PLAYING) {
            this.engine.triggerHumanBomb();
          }
          this.touchActive = false;
          this.touchId = null;
          this.swipeDir = BM_DIR.NONE;
        }
      }
    };
    surface?.addEventListener('touchend', endTouch, { passive: true, signal: this.signal });
    surface?.addEventListener('touchcancel', endTouch, { passive: true, signal: this.signal });

    // Virtual Joystick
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
      if (dist >= 11) {
        this.joyDir = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? BM_DIR.RIGHT : BM_DIR.LEFT)
          : (dy > 0 ? BM_DIR.DOWN : BM_DIR.UP);
      } else {
        this.joyDir = BM_DIR.NONE;
      }
    };

    const resetStick = () => {
      this.joyActive = false;
      this.joyTouchId = null;
      this.joyDir = BM_DIR.NONE;
      if (this.joyKnobEl) this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
    };

    this.joyBaseEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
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

    // Floating BOMB & DETONATE touch buttons
    this.jumpBtnEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      if (this.engine.state === BM_STATE.ATTRACT) {
        this.engine.startNewGame();
        return;
      }
      this.engine.triggerHumanBomb();
    }, { passive: false, signal: this.signal });

    this.detBtnEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      this.engine.triggerHumanRemote();
    }, { passive: false, signal: this.signal });
  }

  bindHaptics() {
    this.engine.on('bombExploded', ({ isDemo }) => !isDemo && this.rumble(140, 0.4, 0.65));
    this.engine.on('powerupPicked', ({ player, isDemo }) => {
      if (isDemo || !player?.isHuman) return;
      if (this.engine.multiMode) {
        if (player.padIndex >= 0) this.rumble(65, 0.15, 0.35, player.padIndex);
      } else {
        this.rumble(65, 0.15, 0.35);
      }
    });
    this.engine.on('playerDied', ({ player, isDemo }) => {
      if (isDemo || !player?.isHuman) return;
      if (this.engine.multiMode) {
        if (player.padIndex >= 0) this.rumble(360, 0.85, 0.7, player.padIndex);
      } else {
        this.rumble(360, 0.85, 0.7);
      }
    });
  }

  rumble(duration, strong, weak, padIndex = null) {
    if (padIndex === null) {
      this.gamepadPoller.rumbleAll(duration, strong, weak);
      return;
    }
    const gp = this.gamepadPoller.poll(2);
    gp.pads[padIndex]?.rumble(duration, strong, weak);
  }

  dir4ToBmDir(dir4) {
    if (dir4.up) return BM_DIR.UP;
    if (dir4.down) return BM_DIR.DOWN;
    if (dir4.left) return BM_DIR.LEFT;
    if (dir4.right) return BM_DIR.RIGHT;
    return BM_DIR.NONE;
  }

  pollInputAndGamepads() {
    let kbDir = BM_DIR.NONE;
    if (this.dirKeyStack.length > 0) kbDir = this.dirKeyStack[this.dirKeyStack.length - 1];
    else if (this.joyDir !== BM_DIR.NONE) kbDir = this.joyDir;
    else if (this.swipeDir !== BM_DIR.NONE) kbDir = this.swipeDir;

    const gp = this.gamepadPoller.poll(2);

    // Update cabinet gamepad badge + live connected dots in multiplayer lobby
    if (this.gamepadBadge) {
      this.gamepadBadge.classList.toggle('hidden', gp.count === 0);
      if (gp.count > 0) {
        this.gamepadBadge.textContent = gp.badgeText;
      }
    }
    document.querySelectorAll('[data-pad-dot="0"]').forEach((el) => {
      el.classList.toggle('connected', Boolean(gp.pads[0]));
    });
    document.querySelectorAll('[data-pad-dot="1"]').forEach((el) => {
      el.classList.toggle('connected', Boolean(gp.pads[1]));
    });

    const modes = [0, 1, 2, 3, 'multi'];

    const handleGlobalPadButtons = (pad) => {
      if (pad.just('y')) { this.sound.playUiClick(); this.scene.cycleCameraMode(); this.syncButtons(); }
      if (pad.just('l1')) { this.sound.playUiClick(); this.scene.cycleThemeMode(); this.syncButtons(); }
      if (pad.just('l2') || pad.just('l3')) { document.getElementById('btn-crt')?.click(); }
      if (pad.just('select')) { this.sound.unlock(); this.sound.toggleMusic(); this.syncButtons(); }
      if (pad.just('r3')) { this.sound.unlock(); this.sound.toggleMute(); this.syncButtons(); }
    };

    if (this.engine.multiMode) {
      // Strict 1 Keyboard player (p1), Gamepad 0 -> RED (ai1), Gamepad 1 -> BLUE (ai2)
      this.engine.setPlayerDirection('p1', kbDir);
      const padSlots = ['ai1', 'ai2'];
      let padFastForward = false;
      const allHumansDead = this.engine.isBattleMode() && this.engine.players.every((p) => !p.isHuman || !p.alive);

      for (let padIdx = 0; padIdx < 2; padIdx++) {
        const pad = gp.pads[padIdx];
        const slotId = padSlots[padIdx];

        if (!pad) {
          this.engine.setPlayerDirection(slotId, BM_DIR.NONE);
          continue;
        }

        if (this.engine.state === BM_STATE.ATTRACT) {
          if (this.isIdleDemo) {
            if (pad.anyJustPressed()) { this.onReturnMenu?.(); return; }
          } else if (pad.justDir.left) {
            const idx = modes.indexOf('multi');
            this.engine.setModeConfig(modes[(idx + modes.length - 1) % modes.length]);
            this.syncAiButtons();
          } else if (pad.justDir.right) {
            const idx = modes.indexOf('multi');
            this.engine.setModeConfig(modes[(idx + 1) % modes.length]);
            this.syncAiButtons();
          } else if (pad.just('y') || pad.just('l1') || pad.just('r1')) {
            this.sound.playUiClick();
            this.engine.setMultiSubMode(this.engine.multiSubMode === 'battle' ? 'coop' : 'battle');
            this.syncAiButtons();
          } else if (pad.just('x')) {
            if (this.engine.toggleMultiSlot('ai3')) { this.sound.playUiClick(); this.syncAiButtons(); }
          } else if (pad.just('b')) {
            if (this.engine.toggleMultiSlot('ai2')) { this.sound.playUiClick(); this.syncAiButtons(); }
          } else if (pad.just('select') || pad.just('home')) {
            this.sound.playUiClick();
            this.onReturnMenu?.();
            return;
          } else if (pad.just('a') || pad.just('start')) {
            this.sound.playUiClick();
            this.engine.startNewGame();
          }
          continue;
        }

        if (this.engine.state === BM_STATE.PAUSED) {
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
          continue;
        }

        if (this.engine.state === BM_STATE.GAME_OVER || this.engine.state === BM_STATE.MATCH_OVER) {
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
          continue;
        }

        this.engine.setPlayerDirection(slotId, this.dir4ToBmDir(pad.dir4));

        if (allHumansDead && pad.down('a')) {
          padFastForward = true;
        }

        if (pad.just('a') || pad.just('r1')) {
          this.sound.unlock();
          this.engine.triggerPlayerBomb(slotId);
        }
        if (pad.just('b') || pad.just('x') || pad.just('r2')) {
          this.sound.unlock();
          this.engine.triggerPlayerRemote(slotId);
        }
        handleGlobalPadButtons(pad);
        if (pad.just('start') || pad.just('home')) {
          this.sound.unlock();
          this.engine.togglePause();
        }
      }

      if (allHumansDead) {
        this.engine.spectateFastForward = this.kbFastForward || padFastForward;
      }
      return;
    }

    // Single-player mode: Keyboard/touch + Gamepad 0 combined drive p1
    let dir = kbDir;
    const pad = gp.pads[0];
    if (pad) {
      if (this.engine.state === BM_STATE.ATTRACT) {
        if (this.isIdleDemo) {
          if (pad.anyJustPressed()) { this.onReturnMenu?.(); return; }
        } else if (pad.justDir.left || pad.justDir.right) {
          const curIdx = Math.max(0, modes.indexOf(this.engine.aiCount));
          const step = pad.justDir.left ? modes.length - 1 : 1;
          const next = modes[(curIdx + step) % modes.length];
          this.engine.setModeConfig(next);
          if (next === 'multi') this.scene.cameraModeIndex = 0;
          this.syncButtons();
          this.syncAiButtons();
        } else if (pad.just('select') || pad.just('home')) {
          this.sound.playUiClick();
          this.onReturnMenu?.();
          return;
        } else if (pad.just('a') || pad.just('start')) {
          this.sound.playUiClick();
          this.engine.startNewGame();
        }
      } else if (this.engine.state === BM_STATE.PAUSED) {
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
      } else if (this.engine.state === BM_STATE.CONTINUE_PROMPT) {
        if (this.engine.continueLockTimer <= 0) {
          if (pad.just('a') || pad.just('start')) {
            this.sound.playUiClick();
            this.engine.startNewGame();
          } else if (pad.just('b') || pad.just('x') || pad.just('y')) {
            this.sound.playUiClick();
            this.engine.chooseWatchRest();
          } else if (pad.just('select') || pad.just('home')) {
            this.sound.playUiClick();
            this.onReturnMenu?.();
            return;
          }
        }
      } else if (this.engine.state === BM_STATE.GAME_OVER || this.engine.state === BM_STATE.MATCH_OVER) {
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
        const pDir = this.dir4ToBmDir(pad.dir4);
        if (pDir !== BM_DIR.NONE) dir = pDir;

        const allHumansDead = this.engine.isBattleMode() && this.engine.players.every((p) => !p.isHuman || !p.alive);
        if (allHumansDead) {
          this.engine.spectateFastForward = this.kbFastForward || pad.down('a');
        }

        if (pad.just('a') || pad.just('r1')) {
          this.sound.unlock();
          this.engine.triggerPlayerBomb('p1');
        }
        if (pad.just('b') || pad.just('x') || pad.just('r2')) {
          this.sound.unlock();
          this.engine.triggerPlayerRemote('p1');
        }
        handleGlobalPadButtons(pad);
        if (pad.just('start') || pad.just('home')) {
          this.sound.unlock();
          this.engine.togglePause();
        }
      }
    }

    this.engine.setPlayerDirection('p1', dir);
  }

  updateHud() {
    const e = this.engine;
    const kbPlayer = e.players.find((p) => p.id === 'p1') || null;
    const isCoop = e.isCoopMode();

    if (this.scoreEl) this.scoreEl.textContent = String(e.score).padStart(6, '0');
    if (this.highScoreEl) this.highScoreEl.textContent = String(e.highScore).padStart(6, '0');
    if (this.levelLblEl) this.levelLblEl.textContent = e.isBattleMode() ? 'ROUND' : (isCoop ? 'CO-OP' : 'STAGE');
    if (this.levelEl) this.levelEl.textContent = String(e.isBattleMode() ? e.round : e.level).padStart(2, '0');

    // Classic centered meta strip: Battle win tally OR Solo/Co-op Lives + Monsters left + Timer
    if (this.livesEl && this.fruitsEl) {
      const mins = Math.floor(e.roundTimer / 60);
      const secs = String(Math.floor(e.roundTimer % 60)).padStart(2, '0');
      const timeColor = e.suddenDeathActive ? '#ff4455' : '#ffffff';

      if (e.isBattleMode()) {
        const scoresHtml = e.players.map((pl) => {
          const wins = e.winCounts.get(pl.id) || 0;
          const stars = '★'.repeat(wins) + '·'.repeat(Math.max(0, BATTLE_WINS_TARGET - wins));
          const label = e.multiMode ? `${pl.name[0]}[${pl.inputTag}]` : pl.name[0];
          return `<span style="color:${pl.bodyColor};opacity:${pl.alive ? 1 : 0.4}">${label}:${stars}</span>`;
        }).join(' &nbsp; ');
        this.livesEl.innerHTML = `<span class="bm-meta-text">${scoresHtml}</span>`;
        this.fruitsEl.innerHTML = `<span class="bm-meta-text" style="color:${timeColor}">${mins}:${secs}</span>`;
      } else {
        const aliveMon = e.monsters.filter((m) => m.alive).length;
        this.livesEl.innerHTML = `<span class="bm-meta-text">LIVES: ${'♥'.repeat(Math.max(0, e.lives))}</span>`;
        this.fruitsEl.innerHTML = `<span class="bm-meta-text">FOES:${aliveMon} &nbsp; <span style="color:${timeColor}">${mins}:${secs}</span></span>`;
      }
    }

    // Power-up status line + Solo/Co-op Exit Door / Battle Spectating status right under top HUD
    if (this.bmStatsEl) {
      const allHumansDead = e.players.every((p) => !p.isHuman || !p.alive);
      const isSpectating = e.isBattleMode() && !e.isDemoMode() && e.state === BM_STATE.PLAYING && allHumansDead;
      if (isSpectating) {
        this.bmStatsEl.innerHTML = `<span style="color:#ffe229">3X FAST · HOLD SPACE</span>`;
      } else if (e.multiMode && !e.isDemoMode()) {
        const humanStats = e.players
          .filter((p) => p.isHuman)
          .map((p) => {
            const flags = [`${p.inputTag} B${p.maxBombs} F${p.fireRange}`];
            if (p.hasKick) flags.push('K');
            if (p.hasRemote) flags.push('R');
            if (p.hasPierce) flags.push('P');
            if (p.curse) flags.push('☠');
            return `<span style="color:${p.bodyColor};opacity:${p.alive ? 1 : 0.4}">${flags.join(' ')}</span>`;
          });
        if (isCoop && e.monsters.every((m) => !m.alive)) {
          humanStats.push(e.exitDoor?.revealed
            ? `<span style="color:#66ff9e">EXIT OPEN!</span>`
            : `<span style="color:#ffe229">FIND EXIT!</span>`);
        }
        this.bmStatsEl.innerHTML = humanStats.join(' &nbsp;|&nbsp; ');
      } else if (kbPlayer) {
        const tags = [`B:${kbPlayer.maxBombs}`, `F:${kbPlayer.fireRange}`];
        if (kbPlayer.speedLevel > 0) tags.push(`SPD+${kbPlayer.speedLevel}`);
        if (kbPlayer.hasKick) tags.push('KICK');
        if (kbPlayer.hasRemote) {
          const armed = e.bombs.find((b) => b.ownerId === kbPlayer.id && b.isRemote);
          tags.push(armed ? `REMOTE(E) ${Math.ceil(armed.timer)}s` : 'REMOTE(E)');
        }
        if (kbPlayer.hasPierce) tags.push('PIERCE');
        if (kbPlayer.curse) tags.push(`<span class="curse-tag">☠ ${kbPlayer.curse} ${Math.ceil(kbPlayer.curseTimer)}s</span>`);
        if (!e.isBattleMode() && !e.isDemoMode() && e.monsters.every((m) => !m.alive)) {
          tags.push(e.exitDoor?.revealed
            ? `<span style="color:#66ff9e">EXIT OPEN!</span>`
            : `<span style="color:#ffe229">FIND EXIT!</span>`);
        }
        this.bmStatsEl.innerHTML = tags.join(' &nbsp;·&nbsp; ');
      }
    }

    // Show touch Remote Detonate button whenever Keyboard Player holds Remote Detonator on touch/stick
    if (this.detBtnEl) {
      const showDet = Boolean(kbPlayer && kbPlayer.alive && kbPlayer.hasRemote && (this.joystickVisible || 'ontouchstart' in window || navigator.maxTouchPoints > 0));
      this.detBtnEl.classList.toggle('hidden', !showDet);
    }

    // Center Arcade Banner (with crisp GO! launch cue at end of intro!)
    if (this.bannerEl) {
      const themeName = this.scene.getActiveTheme()?.name || 'NEON ARCADE';
      if (e.state === BM_STATE.ROUND_INTRO) {
        if (e.stateTimer <= 0.38) {
          this.bannerEl.innerHTML = `GO!`;
          this.bannerEl.className = 'center-banner clear';
        } else {
          const head = e.isBattleMode()
            ? `ROUND ${e.round}`
            : (isCoop ? `CO-OP STAGE ${e.level}` : `STAGE ${e.level}`);
          this.bannerEl.innerHTML = `${head}<span class="banner-sub">${themeName}</span>`;
          this.bannerEl.className = 'center-banner ready';
        }
      } else if (e.state === BM_STATE.ROUND_OVER) {
        const winText = e.roundWinner
          ? (e.multiMode ? `${e.roundWinner.name} (${e.roundWinner.inputTag}) WINS` : `${e.roundWinner.name} WINS`)
          : 'DRAW';
        this.bannerEl.innerHTML = `${winText}`;
        this.bannerEl.className = 'center-banner clear';
      } else if (e.state === BM_STATE.STAGE_CLEAR) {
        this.bannerEl.innerHTML = `STAGE ${e.level} CLEAR<span class="banner-sub">+1000</span>`;
        this.bannerEl.className = 'center-banner clear';
      } else if (this.deathBannerTimer > 0 && e.state === BM_STATE.PLAYING) {
        if (e.multiMode && this.lastEliminatedPlayer) {
          const dp = this.lastEliminatedPlayer;
          this.bannerEl.innerHTML = `${dp.name} (${dp.inputTag}) OUT!<span class="banner-sub">${isCoop ? '-1 TEAM LIFE' : 'ELIMINATED'}</span>`;
        } else {
          this.bannerEl.innerHTML = e.isBattleMode()
            ? `ELIMINATED!<span class="banner-sub">SPECTATING</span>`
            : `YOU DIED!<span class="banner-sub">-1 LIFE</span>`;
        }
        this.bannerEl.className = 'center-banner danger';
      } else {
        this.bannerEl.className = 'center-banner hidden';
      }
    }

    // Sync theme label
    if (this.btnTheme) this.btnTheme.textContent = this.scene.getThemeLabel();

    // Overlays
    this.titleOverlay?.classList.toggle('hidden', e.state !== BM_STATE.ATTRACT);
    this.pauseOverlay?.classList.toggle('hidden', e.state !== BM_STATE.PAUSED);
    const isContinue = e.state === BM_STATE.CONTINUE_PROMPT;
    this.continueOverlay?.classList.toggle('hidden', !isContinue);
    if (isContinue && this.continueCountdownEl) {
      const digit = Math.min(9, Math.max(0, Math.floor(e.continueTimer)));
      this.continueCountdownEl.textContent = String(digit);
      this.continueCountdownEl.classList.toggle('urgent', digit <= 3);
    }

    const isEnd = e.state === BM_STATE.GAME_OVER || e.state === BM_STATE.MATCH_OVER;
    this.gameoverOverlay?.classList.toggle('hidden', !isEnd);
    if (isEnd) {
      if (this.gameoverTitleEl) {
        if (e.state === BM_STATE.MATCH_OVER && e.roundWinner) {
          this.gameoverTitleEl.textContent = e.multiMode
            ? `${e.roundWinner.name} (${e.roundWinner.inputTag}) CHAMPION!`
            : `${e.roundWinner.name} CHAMPION!`;
          this.gameoverTitleEl.classList.toggle('danger', !e.roundWinner.isHuman);
        } else {
          this.gameoverTitleEl.textContent = 'GAME OVER';
          this.gameoverTitleEl.classList.add('danger');
        }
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
    if (this.deathBannerTimer > 0) {
      this.deathBannerTimer = Math.max(0, this.deathBannerTimer - dt);
    }

    if (this.isIdleDemo) {
      this.demoElapsed += dt;
      if (this.demoElapsed >= this.demoMaxSeconds) {
        this.onReturnMenu?.();
        return;
      }
    }

    this.pollInputAndGamepads();
    this.engine.update(dt);
    this.scene.update(dt);
    this.updateHud();
  }

  dispose() {
    this.disposed = true;
    this.deathBannerTimer = 0;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.abortController.abort();
    this.sound.dispose();
    if (window.__arcadeMusic === this.sound.music) delete window.__arcadeMusic;
    this.scene.dispose();
    this.titleOverlay?.classList.add('hidden');
    this.pauseOverlay?.classList.add('hidden');
    this.continueOverlay?.classList.add('hidden');
    this.gameoverOverlay?.classList.add('hidden');
    this.bannerEl?.classList.add('hidden');
    this.bmStatsEl?.classList.add('hidden');
    document.getElementById('bm-attract-ai')?.classList.add('hidden');
    this.multiSetupEl?.classList.add('hidden');
    if (this.hintsEl) this.hintsEl.textContent = '';
    this.joyBaseEl?.classList.add('hidden');
    this.jumpBtnEl?.classList.add('hidden');
    this.detBtnEl?.classList.add('hidden');
    this.btnStick?.classList.remove('active');
    this.btnMute?.classList.remove('muted');
  }
}
