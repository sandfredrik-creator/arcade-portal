import { DIR, GAME_STATE, oppositeDir } from '../game/constants.js';

function leftOf(d) {
  if (d === DIR.UP) return DIR.LEFT;
  if (d === DIR.LEFT) return DIR.DOWN;
  if (d === DIR.DOWN) return DIR.RIGHT;
  if (d === DIR.RIGHT) return DIR.UP;
  return DIR.LEFT;
}

function rightOf(d) {
  if (d === DIR.UP) return DIR.RIGHT;
  if (d === DIR.RIGHT) return DIR.DOWN;
  if (d === DIR.DOWN) return DIR.LEFT;
  if (d === DIR.LEFT) return DIR.UP;
  return DIR.RIGHT;
}

export class InputManager {
  constructor(engine, callbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    this.abortController = new AbortController();
    this.signal = this.abortController.signal;

    this.gamepadConnected = false;
    this.gamepadName = '';
    this.prevButtons = new Map();

    // Held-key priority stack eliminates OS key-repeat sluggishness completely!
    this.dirKeyStack = [];
    this.prevGamepadDir = DIR.NONE;
    this.prevJoyDir = DIR.NONE;

    // Touch swipe & quick-tap jump tracking
    this.touchActive = false;
    this.touchId = null;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchStartTime = 0;
    this.touchSwiped = false;
    this.touchAnchorX = 0;
    this.touchAnchorY = 0;

    // Floating virtual joystick + mobile jump button
    this.joystickVisible = false;
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyBaseEl = document.getElementById('virtual-joystick');
    this.joyKnobEl = document.getElementById('joystick-knob');
    this.jumpBtnEl = document.getElementById('btn-jump-touch');

    this.bindKeyboard();
    this.bindTouchSwipes();
    this.bindVirtualJoystick();
    this.bindJumpButton();
    this.bindAttractStart();
    this.bindGamepadEvents();
    this.bindHaptics();

    // Auto-show the compact floating JUMP button on touch-capable devices (iPad/Phone)
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      this.jumpBtnEl?.classList.remove('hidden');
    }
  }

  dispose() {
    this.abortController.abort();
    this.dirKeyStack = [];
    this.joyBaseEl?.classList.add('hidden');
    this.jumpBtnEl?.classList.add('hidden');
  }

  emitDirection(dir, isRepeatHold = false) {
    if (!dir || dir === DIR.NONE) return;
    this.callbacks.onUnlockAudio?.();

    if (this.callbacks.isFpvMode?.()) {
      // First-Person relative steering: Left = turn left 90°, Right = turn right 90°, Up = straight, Down = 180° U-turn!
      if (isRepeatHold) return; // Never spin in circles while holding a stick/key in FPV
      const cur = this.engine.pacman.facing === DIR.NONE ? DIR.LEFT : this.engine.pacman.facing;
      let worldDir = cur;
      if (dir === DIR.LEFT) worldDir = leftOf(cur);
      else if (dir === DIR.RIGHT) worldDir = rightOf(cur);
      else if (dir === DIR.DOWN) worldDir = oppositeDir(cur);
      else if (dir === DIR.UP) worldDir = cur;
      this.engine.queueDirection(worldDir);
      return;
    }

    this.engine.queueDirection(dir);
  }

  emitJump() {
    this.callbacks.onUnlockAudio?.();
    this.engine.tryJump();
  }

  startFromDemo() {
    if (this.engine.state === GAME_STATE.TITLE) {
      this.callbacks.onStart?.();
      return true;
    }
    return false;
  }

  keyToDir(k) {
    if (k === 'arrowup' || k === 'w') return DIR.UP;
    if (k === 'arrowdown' || k === 's') return DIR.DOWN;
    if (k === 'arrowleft' || k === 'a') return DIR.LEFT;
    if (k === 'arrowright' || k === 'd') return DIR.RIGHT;
    return DIR.NONE;
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }

      // On classic silent demo start screen: ANY key starts the game!
      if (this.engine.state === GAME_STATE.TITLE) {
        if (!['shift', 'control', 'alt', 'meta'].includes(k)) {
          this.callbacks.onUnlockAudio?.();
          // Still allow HUD hotkeys C / T / M / J during demo without forcing start
          if (k === 'c') { this.callbacks.onCamera?.(); return; }
          if (k === 't') { this.callbacks.onTheme?.(); return; }
          if (k === 'm') { this.callbacks.onMute?.(); return; }
          if (k === 'j') { this.toggleVirtualJoystick(); return; }
          this.startFromDemo();
        }
        return;
      }

      this.callbacks.onUnlockAudio?.();

      // Ignore OS key-repeat events so holding one key never overrides a freshly pressed turn!
      if (e.repeat) return;

      const dir = this.keyToDir(k);
      if (dir !== DIR.NONE) {
        this.dirKeyStack = this.dirKeyStack.filter((d) => d !== dir);
        this.dirKeyStack.push(dir);
        this.emitDirection(dir);
        return;
      }

      if (k === ' ' || k === 'shift') {
        if (this.engine.state === GAME_STATE.GAME_OVER) {
          this.callbacks.onStart?.();
        } else if (this.engine.state === GAME_STATE.PAUSED) {
          this.callbacks.onPause?.();
        } else {
          this.emitJump();
        }
      } else if (k === 'p' || k === 'escape') {
        this.callbacks.onPause?.();
      } else if (k === 'c') {
        this.callbacks.onCamera?.();
      } else if (k === 't') {
        this.callbacks.onTheme?.();
      } else if (k === 'm') {
        this.callbacks.onMute?.();
      } else if (k === 'j') {
        this.toggleVirtualJoystick();
      } else if (k === 'enter') {
        if (this.engine.state === GAME_STATE.GAME_OVER) {
          this.callbacks.onStart?.();
        } else if (this.engine.state === GAME_STATE.PAUSED) {
          this.callbacks.onPause?.();
        }
      }
    }, { passive: false, signal: this.signal });

    window.addEventListener('keyup', (e) => {
      const dir = this.keyToDir(e.key.toLowerCase());
      if (dir !== DIR.NONE) {
        this.dirKeyStack = this.dirKeyStack.filter((d) => d !== dir);
        // If player is still holding a previous direction key, immediately steer that way (in non-FPV modes)
        if (!this.callbacks.isFpvMode?.() && this.dirKeyStack.length > 0 && this.engine.state === GAME_STATE.PLAYING) {
          this.emitDirection(this.dirKeyStack[this.dirKeyStack.length - 1]);
        }
      }
    }, { signal: this.signal });

    window.addEventListener('blur', () => {
      this.dirKeyStack = [];
    }, { signal: this.signal });
  }

  bindAttractStart() {
    const attractEl = document.getElementById('overlay-title');
    if (attractEl) {
      attractEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        this.startFromDemo();
      }, { signal: this.signal });
    }
  }

  bindTouchSwipes() {
    const surface = document.getElementById('canvas-container');
    if (!surface) return;

    const SWIPE_THRESHOLD = 14; // Tight, immediate swipe sensitivity!

    surface.addEventListener('touchstart', (e) => {
      this.callbacks.onUnlockAudio?.();
      if (this.startFromDemo()) return;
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

    surface.addEventListener('touchmove', (e) => {
      if (!this.touchActive) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.touchId) continue;
        e.preventDefault();
        const dx = t.clientX - this.touchAnchorX;
        const dy = t.clientY - this.touchAnchorY;
        const dist = Math.hypot(dx, dy);

        if (dist >= SWIPE_THRESHOLD) {
          this.touchSwiped = true;
          if (Math.abs(dx) > Math.abs(dy)) {
            this.emitDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
          } else {
            this.emitDirection(dy > 0 ? DIR.DOWN : DIR.UP);
          }
          this.touchAnchorX = t.clientX;
          this.touchAnchorY = t.clientY;
        }
      }
    }, { passive: false, signal: this.signal });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touchId) {
          const elapsed = performance.now() - this.touchStartTime;
          const totalDist = Math.hypot(t.clientX - this.touchStartX, t.clientY - this.touchStartY);
          // Quick tap anywhere on screen jumps!
          if (!this.touchSwiped && totalDist < 12 && elapsed < 240 && this.engine.state === GAME_STATE.PLAYING) {
            this.emitJump();
          }
          this.touchActive = false;
          this.touchId = null;
        }
      }
    };
    surface.addEventListener('touchend', endTouch, { passive: true, signal: this.signal });
    surface.addEventListener('touchcancel', endTouch, { passive: true, signal: this.signal });

    // Desktop mouse click/drag steering + demo start
    let mouseDown = false;
    let mx = 0;
    let my = 0;
    surface.addEventListener('pointerdown', (e) => {
      this.callbacks.onUnlockAudio?.();
      if (e.pointerType === 'touch') return;
      if (this.startFromDemo()) return;
      mouseDown = true;
      mx = e.clientX;
      my = e.clientY;
    }, { signal: this.signal });
    window.addEventListener('pointermove', (e) => {
      if (!mouseDown || e.pointerType === 'touch') return;
      const dx = e.clientX - mx;
      const dy = e.clientY - my;
      if (Math.hypot(dx, dy) >= 18) {
        if (Math.abs(dx) > Math.abs(dy)) this.emitDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
        else this.emitDirection(dy > 0 ? DIR.DOWN : DIR.UP);
        mx = e.clientX;
        my = e.clientY;
      }
    }, { signal: this.signal });
    window.addEventListener('pointerup', () => { mouseDown = false; }, { signal: this.signal });
  }

  toggleVirtualJoystick(forceState = null) {
    this.joystickVisible = forceState !== null ? forceState : !this.joystickVisible;
    if (this.joyBaseEl) {
      this.joyBaseEl.classList.toggle('hidden', !this.joystickVisible);
    }
    if (this.jumpBtnEl) {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      this.jumpBtnEl.classList.toggle('hidden', !this.joystickVisible && !isTouch);
    }
    return this.joystickVisible;
  }

  bindJumpButton() {
    if (!this.jumpBtnEl) return;
    this.jumpBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUnlockAudio?.();
      if (this.startFromDemo()) return;
      this.emitJump();
    }, { passive: false, signal: this.signal });
  }

  bindVirtualJoystick() {
    if (!this.joyBaseEl || !this.joyKnobEl) return;

    const handleStick = (clientX, clientY) => {
      const rect = this.joyBaseEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.34;

      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);

      const kx = Math.cos(angle) * clampedDist;
      const ky = Math.sin(angle) * clampedDist;
      this.joyKnobEl.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;

      if (dist >= 11) {
        let jDir = DIR.NONE;
        if (Math.abs(dx) > Math.abs(dy)) {
          jDir = dx > 0 ? DIR.RIGHT : DIR.LEFT;
        } else {
          jDir = dy > 0 ? DIR.DOWN : DIR.UP;
        }
        this.emitDirection(jDir, jDir === this.prevJoyDir);
        this.prevJoyDir = jDir;
      } else {
        this.prevJoyDir = DIR.NONE;
      }
    };

    const resetKnob = () => {
      this.joyActive = false;
      this.joyTouchId = null;
      this.prevJoyDir = DIR.NONE;
      this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
    };

    this.joyBaseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUnlockAudio?.();
      if (this.startFromDemo()) return;
      this.joyActive = true;
      this.joyTouchId = e.pointerId;
      this.joyBaseEl.setPointerCapture(e.pointerId);
      handleStick(e.clientX, e.clientY);
    }, { passive: false, signal: this.signal });

    this.joyBaseEl.addEventListener('pointermove', (e) => {
      if (!this.joyActive || e.pointerId !== this.joyTouchId) return;
      e.preventDefault();
      e.stopPropagation();
      handleStick(e.clientX, e.clientY);
    }, { passive: false, signal: this.signal });

    this.joyBaseEl.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.joyTouchId) resetKnob();
    }, { signal: this.signal });
    this.joyBaseEl.addEventListener('pointercancel', resetKnob, { signal: this.signal });
  }

  bindGamepadEvents() {
    window.addEventListener('gamepadconnected', (e) => {
      this.gamepadConnected = true;
      this.gamepadName = e.gamepad.id || 'GAMEPAD';
      this.callbacks.onGamepadStatus?.(true, this.gamepadName);
    }, { signal: this.signal });

    window.addEventListener('gamepaddisconnected', () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      this.gamepadConnected = pads.length > 0;
      this.gamepadName = pads[0]?.id || '';
      this.callbacks.onGamepadStatus?.(this.gamepadConnected, this.gamepadName);
    }, { signal: this.signal });
  }

  bindHaptics() {
    this.engine.on('powerPellet', ({ isDemo }) => !isDemo && this.rumble(140, 0.25, 0.6));
    this.engine.on('ghostEaten', ({ isDemo }) => !isDemo && this.rumble(180, 0.5, 0.85));
    this.engine.on('ghostJumped', ({ isDemo }) => !isDemo && this.rumble(75, 0.15, 0.45));
    this.engine.on('pacmanLand', ({ primary, isDemo }) => !isDemo && primary && this.rumble(45, 0.12, 0.22));
    this.engine.on('fruitEaten', ({ isDemo }) => !isDemo && this.rumble(90, 0.18, 0.4));
    this.engine.on('pacmanDied', ({ isDemo }) => !isDemo && this.rumble(420, 0.85, 0.7));
  }

  rumble(durationMs, strong, weak) {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (!pad || !pad.vibrationActuator) continue;
      try {
        pad.vibrationActuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          strongMagnitude: strong,
          weakMagnitude: weak,
        }).catch(() => {});
      } catch {
        // Ignore unsupported rumble
      }
    }
  }

  pollGamepads() {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let activePad = null;
    for (const p of pads) {
      if (p && p.connected) {
        activePad = p;
        break;
      }
    }

    if (!activePad) {
      if (this.gamepadConnected) {
        this.gamepadConnected = false;
        this.gamepadName = '';
        this.callbacks.onGamepadStatus?.(false, '');
      }
      return;
    }

    if (!this.gamepadConnected) {
      this.gamepadConnected = true;
      this.gamepadName = activePad.id || 'GAMEPAD';
      this.callbacks.onGamepadStatus?.(true, this.gamepadName);
    }

    const b = activePad.buttons;
    const isPressed = (idx) => Boolean(b[idx] && (b[idx].pressed || b[idx].value > 0.5));
    const wasPressed = (idx) => Boolean(this.prevButtons.get(idx));
    const justPressed = (idx) => isPressed(idx) && !wasPressed(idx);

    // On silent demo start screen: pressing ANY gamepad button immediately starts the game!
    if (this.engine.state === GAME_STATE.TITLE) {
      for (let i = 0; i < b.length; i++) {
        if (justPressed(i)) {
          this.callbacks.onUnlockAudio?.();
          this.startFromDemo();
          break;
        }
      }
      for (let i = 0; i < b.length; i++) this.prevButtons.set(i, isPressed(i));
      return;
    }

    // 1. D-Pad buttons (12=Up, 13=Down, 14=Left, 15=Right)
    let dir = DIR.NONE;
    if (isPressed(12)) dir = DIR.UP;
    else if (isPressed(13)) dir = DIR.DOWN;
    else if (isPressed(14)) dir = DIR.LEFT;
    else if (isPressed(15)) dir = DIR.RIGHT;

    // 2. Left / Right Analog Stick (tighter 0.28 deadzone for instant snap!)
    if (dir === DIR.NONE && activePad.axes && activePad.axes.length >= 2) {
      const deadzone = 0.28;
      const ax = activePad.axes[0] || 0;
      const ay = activePad.axes[1] || 0;
      if (Math.hypot(ax, ay) > deadzone) {
        if (Math.abs(ax) > Math.abs(ay)) dir = ax > 0 ? DIR.RIGHT : DIR.LEFT;
        else dir = ay > 0 ? DIR.DOWN : DIR.UP;
      } else if (activePad.axes.length >= 4) {
        const rx = activePad.axes[2] || 0;
        const ry = activePad.axes[3] || 0;
        if (Math.hypot(rx, ry) > deadzone) {
          if (Math.abs(rx) > Math.abs(ry)) dir = rx > 0 ? DIR.RIGHT : DIR.LEFT;
          else dir = ry > 0 ? DIR.DOWN : DIR.UP;
        }
      }
    }

    if (dir !== DIR.NONE) {
      this.emitDirection(dir, dir === this.prevGamepadDir);
    }
    this.prevGamepadDir = dir;

    // 3. Action buttons: A/Cross (0), B/Circle (1), R1/RB (5) = Jump during play!
    if (justPressed(0) || justPressed(1) || justPressed(5)) {
      this.callbacks.onUnlockAudio?.();
      if (this.engine.state === GAME_STATE.GAME_OVER) {
        this.callbacks.onStart?.();
      } else if (this.engine.state === GAME_STATE.PLAYING) {
        this.emitJump();
      }
    }
    if (justPressed(9)) {
      this.callbacks.onUnlockAudio?.();
      if (this.engine.state === GAME_STATE.GAME_OVER) {
        this.callbacks.onStart?.();
      } else {
        this.callbacks.onPause?.();
      }
    }
    if (justPressed(3)) {
      this.callbacks.onUnlockAudio?.();
      this.callbacks.onCamera?.();
    }
    if (justPressed(2)) {
      this.callbacks.onUnlockAudio?.();
      this.callbacks.onTheme?.();
    }
    if (justPressed(8)) {
      this.callbacks.onUnlockAudio?.();
      this.callbacks.onMute?.();
    }

    for (let i = 0; i < b.length; i++) {
      this.prevButtons.set(i, isPressed(i));
    }
  }
}
