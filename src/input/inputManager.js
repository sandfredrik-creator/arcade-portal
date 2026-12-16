import { DIR, GAME_STATE } from '../game/constants.js';

export class InputManager {
  constructor(engine, callbacks) {
    this.engine = engine;
    this.callbacks = callbacks; // { onStart, onPause, onCamera, onMute, onUnlockAudio, onGamepadStatus }

    this.gamepadConnected = false;
    this.gamepadName = '';
    this.prevButtons = new Map();

    // Swipe gesture tracking (supports continuous one-thumb steering!)
    this.touchActive = false;
    this.touchId = null;
    this.touchAnchorX = 0;
    this.touchAnchorY = 0;

    // Floating virtual joystick state
    this.joystickVisible = false;
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyBaseEl = document.getElementById('virtual-joystick');
    this.joyKnobEl = document.getElementById('joystick-knob');

    this.bindKeyboard();
    this.bindTouchSwipes();
    this.bindVirtualJoystick();
    this.bindGamepadEvents();
    this.bindHaptics();
  }

  emitDirection(dir) {
    if (!dir || dir === DIR.NONE) return;
    this.callbacks.onUnlockAudio?.();
    this.engine.queueDirection(dir);
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      this.callbacks.onUnlockAudio?.();
      const k = e.key.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }

      if (k === 'arrowup' || k === 'w') this.emitDirection(DIR.UP);
      else if (k === 'arrowdown' || k === 's') this.emitDirection(DIR.DOWN);
      else if (k === 'arrowleft' || k === 'a') this.emitDirection(DIR.LEFT);
      else if (k === 'arrowright' || k === 'd') this.emitDirection(DIR.RIGHT);
      else if (k === 'p' || k === 'escape') this.callbacks.onPause?.();
      else if (k === 'c') this.callbacks.onCamera?.();
      else if (k === 'm') this.callbacks.onMute?.();
      else if (k === 'j') this.toggleVirtualJoystick();
      else if (k === 'enter' || k === ' ') {
        if (this.engine.state === GAME_STATE.TITLE || this.engine.state === GAME_STATE.GAME_OVER) {
          this.callbacks.onStart?.();
        } else if (this.engine.state === GAME_STATE.PAUSED) {
          this.callbacks.onPause?.();
        }
      }
    }, { passive: false });
  }

  bindTouchSwipes() {
    const surface = document.getElementById('canvas-container');
    if (!surface) return;

    const SWIPE_THRESHOLD = 20;

    surface.addEventListener('touchstart', (e) => {
      this.callbacks.onUnlockAudio?.();
      if (this.joyActive) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.touchActive = true;
      this.touchId = t.identifier;
      this.touchAnchorX = t.clientX;
      this.touchAnchorY = t.clientY;
    }, { passive: true });

    surface.addEventListener('touchmove', (e) => {
      if (!this.touchActive) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.touchId) continue;
        e.preventDefault();
        const dx = t.clientX - this.touchAnchorX;
        const dy = t.clientY - this.touchAnchorY;
        const dist = Math.hypot(dx, dy);

        if (dist >= SWIPE_THRESHOLD) {
          if (Math.abs(dx) > Math.abs(dy)) {
            this.emitDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
          } else {
            this.emitDirection(dy > 0 ? DIR.DOWN : DIR.UP);
          }
          // Re-anchor smoothly so the player can steer continuously without lifting their thumb!
          this.touchAnchorX = t.clientX;
          this.touchAnchorY = t.clientY;
        }
      }
    }, { passive: false });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touchId) {
          this.touchActive = false;
          this.touchId = null;
        }
      }
    };
    surface.addEventListener('touchend', endTouch, { passive: true });
    surface.addEventListener('touchcancel', endTouch, { passive: true });

    // Also support mouse drag steering on desktop/hybrid touchscreen laptops!
    let mouseDown = false;
    let mx = 0;
    let my = 0;
    surface.addEventListener('pointerdown', (e) => {
      this.callbacks.onUnlockAudio?.();
      if (e.pointerType === 'touch') return;
      mouseDown = true;
      mx = e.clientX;
      my = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!mouseDown || e.pointerType === 'touch') return;
      const dx = e.clientX - mx;
      const dy = e.clientY - my;
      if (Math.hypot(dx, dy) >= 24) {
        if (Math.abs(dx) > Math.abs(dy)) this.emitDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
        else this.emitDirection(dy > 0 ? DIR.DOWN : DIR.UP);
        mx = e.clientX;
        my = e.clientY;
      }
    });
    window.addEventListener('pointerup', () => { mouseDown = false; });
  }

  toggleVirtualJoystick(forceState = null) {
    this.joystickVisible = forceState !== null ? forceState : !this.joystickVisible;
    if (this.joyBaseEl) {
      this.joyBaseEl.classList.toggle('hidden', !this.joystickVisible);
    }
    return this.joystickVisible;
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

      if (dist >= 14) {
        if (Math.abs(dx) > Math.abs(dy)) {
          this.emitDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
        } else {
          this.emitDirection(dy > 0 ? DIR.DOWN : DIR.UP);
        }
      }
    };

    const resetKnob = () => {
      this.joyActive = false;
      this.joyTouchId = null;
      this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
    };

    this.joyBaseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onUnlockAudio?.();
      this.joyActive = true;
      this.joyTouchId = e.pointerId;
      this.joyBaseEl.setPointerCapture(e.pointerId);
      handleStick(e.clientX, e.clientY);
    }, { passive: false });

    this.joyBaseEl.addEventListener('pointermove', (e) => {
      if (!this.joyActive || e.pointerId !== this.joyTouchId) return;
      e.preventDefault();
      e.stopPropagation();
      handleStick(e.clientX, e.clientY);
    }, { passive: false });

    this.joyBaseEl.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.joyTouchId) resetKnob();
    });
    this.joyBaseEl.addEventListener('pointercancel', resetKnob);
  }

  bindGamepadEvents() {
    window.addEventListener('gamepadconnected', (e) => {
      this.gamepadConnected = true;
      this.gamepadName = e.gamepad.id || 'GAMEPAD';
      this.callbacks.onGamepadStatus?.(true, this.gamepadName);
    });

    window.addEventListener('gamepaddisconnected', () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      this.gamepadConnected = pads.length > 0;
      this.gamepadName = pads[0]?.id || '';
      this.callbacks.onGamepadStatus?.(this.gamepadConnected, this.gamepadName);
    });
  }

  bindHaptics() {
    this.engine.on('powerPellet', () => this.rumble(140, 0.25, 0.6));
    this.engine.on('ghostEaten', () => this.rumble(180, 0.5, 0.85));
    this.engine.on('fruitEaten', () => this.rumble(90, 0.18, 0.4));
    this.engine.on('pacmanDied', () => this.rumble(420, 0.85, 0.7));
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
        // Not supported on this browser/gamepad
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

    // 1. D-Pad buttons (standard mapping: 12=Up, 13=Down, 14=Left, 15=Right)
    let dir = DIR.NONE;
    if (isPressed(12)) dir = DIR.UP;
    else if (isPressed(13)) dir = DIR.DOWN;
    else if (isPressed(14)) dir = DIR.LEFT;
    else if (isPressed(15)) dir = DIR.RIGHT;

    // 2. Left Analog Stick (axes 0, 1) & Right Analog Stick (axes 2, 3)
    if (dir === DIR.NONE && activePad.axes && activePad.axes.length >= 2) {
      const deadzone = 0.34;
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
      this.emitDirection(dir);
    }

    // 3. Action buttons (edge-triggered)
    if (justPressed(0) || justPressed(9)) {
      this.callbacks.onUnlockAudio?.();
      if (this.engine.state === GAME_STATE.TITLE || this.engine.state === GAME_STATE.GAME_OVER) {
        this.callbacks.onStart?.();
      } else if (justPressed(9)) {
        this.callbacks.onPause?.();
      }
    }
    if (justPressed(3)) {
      this.callbacks.onUnlockAudio?.();
      this.callbacks.onCamera?.();
    }
    if (justPressed(8)) {
      this.callbacks.onUnlockAudio?.();
      this.callbacks.onMute?.();
    }

    // Record button state for next frame
    for (let i = 0; i < b.length; i++) {
      this.prevButtons.set(i, isPressed(i));
    }
  }
}
