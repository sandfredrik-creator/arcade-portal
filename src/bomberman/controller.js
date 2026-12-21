import { BATTLE_WINS_TARGET, BM_DIR, BM_STATE } from './constants.js';
import { BombermanEngine } from './engine.js';
import { BombermanScene } from './scene.js';
import { BombermanSoundManager } from '../audio/bomberSound.js';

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
    if (titleEl) titleEl.innerHTML = 'BOMBERMAN <span>3D</span>';
    const promptEl = document.getElementById('btn-play');
    if (promptEl) promptEl.textContent = this.isIdleDemo ? 'DEMO — PRESS ANY KEY OR TAP FOR MENU' : 'PRESS ANY KEY OR TAP TO START';
    const hintsEl = document.getElementById('attract-hints');
    if (hintsEl) {
      hintsEl.innerHTML = this.isIdleDemo
        ? 'ARCADE DEMO MODE'
        : 'ARROWS / SWIPE MOVE &nbsp;·&nbsp; SPACE / TAP BOMB &nbsp;·&nbsp; E / SHIFT DETONATE &nbsp;·&nbsp; T THEME &nbsp;·&nbsp; C CAM';
    }

    this.jumpBtnEl = document.getElementById('btn-jump-touch');
    this.detBtnEl = document.getElementById('btn-detonate-touch');
    if (this.jumpBtnEl) this.jumpBtnEl.textContent = 'BOMB';

    this.engine = new BombermanEngine(aiCount);
    this.scene = new BombermanScene(container, this.engine);
    this.sound = new BombermanSoundManager(this.engine);

    if (this.isIdleDemo) {
      this.engine.on('demoEnded', () => {
        if (!this.disposed) this.onReturnMenu?.();
      });
    }

    // Input state
    this.dirKeyStack = [];
    this.prevPadButtons = new Map();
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
    this.gameoverOverlay = document.getElementById('overlay-gameover');
    this.finalScoreEl = document.getElementById('final-score');
    this.finalHighEl = document.getElementById('final-highscore');
    this.gameoverTitleEl = document.getElementById('gameover-heading');

    this.btnMenu = document.getElementById('btn-arcade-menu');
    this.btnTheme = document.getElementById('btn-theme');
    this.btnCam = document.getElementById('btn-camera');
    this.btnStick = document.getElementById('btn-stick');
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

    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  syncButtons() {
    if (this.btnCam) this.btnCam.textContent = `CAM: ${this.scene.getCameraMode().label}`;
    if (this.btnTheme) this.btnTheme.textContent = `THEME: ${this.scene.getThemeLabel()}`;
    if (this.btnMute) {
      this.btnMute.textContent = this.sound.muted ? 'SFX OFF' : 'SFX ON';
      this.btnMute.classList.toggle('muted', this.sound.muted);
    }
  }

  syncAiButtons() {
    const btns = document.querySelectorAll('#bm-attract-ai [data-ai]');
    btns.forEach((b) => {
      const val = parseInt(b.getAttribute('data-ai'), 10);
      b.classList.toggle('active', val === this.engine.aiCount);
    });
  }

  bindButtons() {
    const opts = { signal: this.signal };

    this.btnMenu?.addEventListener('click', () => {
      this.btnMenu.blur();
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

    this.btnMute?.addEventListener('click', () => {
      this.btnMute.blur();
      this.sound.unlock();
      this.sound.toggleMute();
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

    // Inline AI count selector (0 Solo / 1 AI / 2 AI / 3 AI)
    document.querySelectorAll('#bm-attract-ai [data-ai]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.sound.playUiClick();
        const c = parseInt(btn.getAttribute('data-ai'), 10);
        this.engine.setAiCount(c);
        this.syncAiButtons();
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
        if (k === 'm') { this.sound.unlock(); this.sound.toggleMute(); this.syncButtons(); return; }
        if (k === 'j') { this.toggleVirtualJoystick(); return; }
        if (['0', '1', '2', '3'].includes(k)) {
          this.sound.playUiClick();
          this.engine.setAiCount(parseInt(k, 10));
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

      const d = this.keyToDir(k);
      if (d !== BM_DIR.NONE) {
        this.dirKeyStack = this.dirKeyStack.filter((item) => item !== d);
        this.dirKeyStack.push(d);
        return;
      }

      if (k === ' ') {
        if (this.engine.state === BM_STATE.GAME_OVER || this.engine.state === BM_STATE.MATCH_OVER) {
          if (this.engine.endScreenLockTimer <= 0) {
            this.sound.playUiClick();
            this.engine.startNewGame();
          }
        } else if (this.engine.state === BM_STATE.PAUSED) {
          this.engine.togglePause();
        } else if (this.engine.isBattleMode() && this.engine.players[0] && !this.engine.players[0].alive) {
          this.engine.spectateFastForward = true;
        } else {
          this.engine.triggerHumanBomb();
        }
      } else if (k === 'e' || k === 'shift' || k === 'x') {
        this.engine.triggerHumanRemote();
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
    this.engine.on('powerupPicked', ({ isDemo }) => !isDemo && this.rumble(65, 0.15, 0.35));
    this.engine.on('playerDied', ({ player, isDemo }) => !isDemo && player.isHuman && this.rumble(360, 0.85, 0.7));
  }

  rumble(duration, strong, weak) {
    if (!navigator.getGamepads) return;
    for (const pad of navigator.getGamepads()) {
      if (!pad || !pad.vibrationActuator) continue;
      try {
        pad.vibrationActuator.playEffect('dual-rumble', { startDelay: 0, duration, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
      } catch { /* ignore */ }
    }
  }

  pollInputAndGamepads() {
    let dir = BM_DIR.NONE;
    if (this.dirKeyStack.length > 0) dir = this.dirKeyStack[this.dirKeyStack.length - 1];
    else if (this.joyDir !== BM_DIR.NONE) dir = this.joyDir;
    else if (this.swipeDir !== BM_DIR.NONE) dir = this.swipeDir;

    // Poll Gamepad
    if (navigator.getGamepads) {
      const pads = Array.from(navigator.getGamepads()).filter((p) => p && p.connected);
      const pad = pads[0];
      if (this.gamepadBadge) this.gamepadBadge.classList.toggle('hidden', !pad);

      if (pad) {
        const b = pad.buttons;
        const isDown = (i) => Boolean(b[i] && (b[i].pressed || b[i].value > 0.5));
        const just = (i) => isDown(i) && !Boolean(this.prevPadButtons.get(i));

        if (this.engine.state === BM_STATE.ATTRACT) {
          if (this.isIdleDemo) {
            for (let i = 0; i < b.length; i++) {
              if (just(i)) { this.onReturnMenu?.(); return; }
            }
          } else if (just(14)) { this.engine.setAiCount((this.engine.aiCount + 3) % 4); this.syncAiButtons(); }
          else if (just(15)) { this.engine.setAiCount((this.engine.aiCount + 1) % 4); this.syncAiButtons(); }
          else if (just(0) || just(9)) { this.sound.playUiClick(); this.engine.startNewGame(); }
        } else {
          let pDir = BM_DIR.NONE;
          if (isDown(12)) pDir = BM_DIR.UP;
          else if (isDown(13)) pDir = BM_DIR.DOWN;
          else if (isDown(14)) pDir = BM_DIR.LEFT;
          else if (isDown(15)) pDir = BM_DIR.RIGHT;
          else if (pad.axes.length >= 2) {
            const ax = pad.axes[0] || 0;
            const ay = pad.axes[1] || 0;
            if (Math.hypot(ax, ay) > 0.30) {
              pDir = Math.abs(ax) > Math.abs(ay)
                ? (ax > 0 ? BM_DIR.RIGHT : BM_DIR.LEFT)
                : (ay > 0 ? BM_DIR.DOWN : BM_DIR.UP);
            }
          }
          if (pDir !== BM_DIR.NONE) dir = pDir;

          if (just(0)) {
            this.sound.unlock();
            if (this.engine.state === BM_STATE.GAME_OVER || this.engine.state === BM_STATE.MATCH_OVER) this.engine.startNewGame();
            else this.engine.triggerHumanBomb();
          }
          if (just(1) || just(5)) { this.sound.unlock(); this.engine.triggerHumanRemote(); }
          if (just(3)) { this.sound.playUiClick(); this.scene.cycleCameraMode(); this.syncButtons(); }
          if (just(2)) { this.sound.playUiClick(); this.scene.cycleThemeMode(); this.syncButtons(); }
          if (just(9)) { this.sound.unlock(); this.engine.togglePause(); }
        }

        for (let i = 0; i < b.length; i++) this.prevPadButtons.set(i, isDown(i));
      }
    }

    this.engine.setHumanDirection(dir);
  }

  updateHud() {
    const e = this.engine;
    const p1 = e.players[0];

    if (this.scoreEl) this.scoreEl.textContent = String(e.score).padStart(6, '0');
    if (this.highScoreEl) this.highScoreEl.textContent = String(e.highScore).padStart(6, '0');
    if (this.levelLblEl) this.levelLblEl.textContent = e.isBattleMode() ? 'ROUND' : 'STAGE';
    if (this.levelEl) this.levelEl.textContent = String(e.isBattleMode() ? e.round : e.level);

    // Classic centered meta strip: Battle win tally OR Solo Lives + Monsters left + Timer
    if (this.livesEl && this.fruitsEl) {
      const mins = Math.floor(e.roundTimer / 60);
      const secs = String(Math.floor(e.roundTimer % 60)).padStart(2, '0');
      const timeColor = e.suddenDeathActive ? '#ff4455' : '#ffffff';

      if (e.isBattleMode()) {
        const scoresHtml = e.players.map((pl) => {
          const wins = e.winCounts.get(pl.id) || 0;
          const stars = '★'.repeat(wins) + '·'.repeat(Math.max(0, BATTLE_WINS_TARGET - wins));
          return `<span style="color:${pl.bodyColor};opacity:${pl.alive ? 1 : 0.4}">${pl.name[0]}:${stars}</span>`;
        }).join(' &nbsp; ');
        this.livesEl.innerHTML = `<span class="bm-meta-text">${scoresHtml}</span>`;
        this.fruitsEl.innerHTML = `<span class="bm-meta-text" style="color:${timeColor}">${mins}:${secs}</span>`;
      } else {
        const aliveMon = e.monsters.filter((m) => m.alive).length;
        this.livesEl.innerHTML = `<span class="bm-meta-text">LIVES: ${'♥'.repeat(Math.max(0, e.lives))}</span>`;
        this.fruitsEl.innerHTML = `<span class="bm-meta-text">FOES:${aliveMon} &nbsp; <span style="color:${timeColor}">${mins}:${secs}</span></span>`;
      }
    }

    // Power-up status line + Solo Exit Door / Battle Spectating status right under top HUD
    if (this.bmStatsEl && p1) {
      const isSpectating = e.isBattleMode() && !e.isDemoMode() && e.state === BM_STATE.PLAYING && !p1.alive;
      if (isSpectating) {
        this.bmStatsEl.innerHTML = `<span style="color:#ffe229">SPECTATING &nbsp;·&nbsp; HOLD SPACE FOR 3X SPEED</span>`;
      } else {
        const tags = [`B:${p1.maxBombs}`, `F:${p1.fireRange}`];
        if (p1.speedLevel > 0) tags.push(`SPD+${p1.speedLevel}`);
        if (p1.hasKick) tags.push('KICK');
        if (p1.hasRemote) {
          const armed = e.bombs.find((b) => b.ownerId === p1.id && b.isRemote);
          tags.push(armed ? `REMOTE(E) ${Math.ceil(armed.timer)}s` : 'REMOTE(E)');
        }
        if (p1.hasPierce) tags.push('PIERCE');
        if (p1.curse) tags.push(`<span class="curse-tag">☠ ${p1.curse} ${Math.ceil(p1.curseTimer)}s</span>`);
        if (!e.isBattleMode() && !e.isDemoMode() && e.monsters.every((m) => !m.alive)) {
          tags.push(e.exitDoor?.revealed
            ? `<span style="color:#66ff9e">EXIT OPEN!</span>`
            : `<span style="color:#ffe229">FIND EXIT!</span>`);
        }
        this.bmStatsEl.innerHTML = tags.join(' &nbsp;·&nbsp; ');
      }
    }

    // Show touch Remote Detonate button whenever Player 1 holds Remote Detonator on touch/stick
    if (this.detBtnEl) {
      const showDet = Boolean(p1 && p1.alive && p1.hasRemote && (this.joystickVisible || 'ontouchstart' in window || navigator.maxTouchPoints > 0));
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
          const head = e.isBattleMode() ? `ROUND ${e.round}` : `STAGE ${e.level}`;
          this.bannerEl.innerHTML = `${head}<span class="banner-sub">${themeName}</span>`;
          this.bannerEl.className = 'center-banner ready';
        }
      } else if (e.state === BM_STATE.ROUND_OVER) {
        const winText = e.roundWinner ? `${e.roundWinner.name} WINS!` : 'DRAW GAME!';
        this.bannerEl.innerHTML = `${winText}<span class="banner-sub">FIRST TO ${BATTLE_WINS_TARGET} WINS</span>`;
        this.bannerEl.className = 'center-banner clear';
      } else if (e.state === BM_STATE.STAGE_CLEAR) {
        this.bannerEl.innerHTML = `STAGE ${e.level} CLEAR!<span class="banner-sub">+1000 BONUS</span>`;
        this.bannerEl.className = 'center-banner clear';
      } else {
        this.bannerEl.className = 'center-banner hidden';
      }
    }

    // Sync theme label
    if (this.btnTheme) this.btnTheme.textContent = `THEME: ${this.scene.getThemeLabel()}`;

    // Overlays
    this.titleOverlay?.classList.toggle('hidden', e.state !== BM_STATE.ATTRACT);
    this.pauseOverlay?.classList.toggle('hidden', e.state !== BM_STATE.PAUSED);

    const isEnd = e.state === BM_STATE.GAME_OVER || e.state === BM_STATE.MATCH_OVER;
    this.gameoverOverlay?.classList.toggle('hidden', !isEnd);
    if (isEnd) {
      if (this.gameoverTitleEl) {
        if (e.state === BM_STATE.MATCH_OVER && e.roundWinner) {
          this.gameoverTitleEl.textContent = `${e.roundWinner.name} CHAMPION!`;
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
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.abortController.abort();
    this.sound.dispose();
    this.scene.dispose();
    this.titleOverlay?.classList.add('hidden');
    this.pauseOverlay?.classList.add('hidden');
    this.gameoverOverlay?.classList.add('hidden');
    this.bannerEl?.classList.add('hidden');
    this.bmStatsEl?.classList.add('hidden');
    document.getElementById('bm-attract-ai')?.classList.add('hidden');
    this.joyBaseEl?.classList.add('hidden');
    this.jumpBtnEl?.classList.add('hidden');
    this.detBtnEl?.classList.add('hidden');
    this.btnStick?.classList.remove('active');
    this.btnMute?.classList.remove('muted');
  }
}
