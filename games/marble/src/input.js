// MARBLE MADNESS — Hybrid Input Controller (Mouse/Trackpad Trackball + Keyboard + Touch Trackball Pad + Gamepad)

import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';
import { PHYSICS } from './constants.js';

export class MarbleInput {
  constructor(canvas, trackballPadEl, trackballSphereEl) {
    this.canvas = canvas;
    this.padEl = trackballPadEl;
    this.sphereEl = trackballSphereEl;

    this.keys = new Set();
    this.gamepadPoller = new GamepadPoller();

    // Accumulated trackball flick impulses (consumed once per physics frame)
    this.pendingImpX = 0;
    this.pendingImpZ = 0;

    // Visual trackball roll indicator for touch pad
    this.padSpinX = 0;
    this.padSpinY = 0;

    // Mouse / Trackpad drag state
    this.mouseDragging = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.pointerLocked = false;

    // Touch trackball state
    this.activeTouchId = null;
    this.lastTouchX = 0;
    this.lastTouchY = 0;

    this.onAction = null; // callback for start/pause/camera/restart/menu/music/mute

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      this.keys.add(k);

      if (e.repeat) return;
      if (k === 'enter' || k === ' ') this.onAction?.('start_or_confirm');
      else if (k === 'p') this.onAction?.('pause');
      else if (k === 'r') this.onAction?.('restart');
      else if (k === 'c') this.onAction?.('camera');
      else if (k === 'l') this.togglePointerLock();
      else if (k === 'm') this.onAction?.('music');
      else if (k === 'n') this.onAction?.('mute');
      else if (k === 'escape') {
        if (this.pointerLocked) {
          document.exitPointerLock?.();
        } else {
          this.onAction?.('escape');
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDragging = false;
    });

    // Pointer Lock change tracking
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.onAction?.('pointer_lock_changed', this.pointerLocked);
    });

    // Mouse / Trackpad Virtual Trackball on Canvas
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });

    window.addEventListener('mouseup', () => {
      this.mouseDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this._addTrackballDelta(e.movementX, e.movementY, 1.0);
        return;
      }
      if (!this.mouseDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this._addTrackballDelta(dx, dy, 1.15);
    });

    // Trackpad wheel/two-finger swipe gentle trackball roll (optional bonus on laptops!)
    this.canvas.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) + Math.abs(e.deltaY) > 0.5) {
        e.preventDefault();
        this._addTrackballDelta(-e.deltaX * 0.45, -e.deltaY * 0.45, 0.7);
      }
    }, { passive: false });

    // Touch Virtual Trackball (works on BOTH the dedicated Trackball Pad AND anywhere on canvas!)
    const handleTouchStart = (e) => {
      if (this.activeTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.activeTouchId = t.identifier;
      this.lastTouchX = t.clientX;
      this.lastTouchY = t.clientY;
      this.padEl?.classList.add('active');
    };

    const handleTouchMove = (e) => {
      if (this.activeTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.activeTouchId) {
          e.preventDefault();
          const dx = t.clientX - this.lastTouchX;
          const dy = t.clientY - this.lastTouchY;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
          this._addTrackballDelta(dx, dy, 1.55);
          break;
        }
      }
    };

    const handleTouchEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.activeTouchId) {
          this.activeTouchId = null;
          this.padEl?.classList.remove('active');
          break;
        }
      }
    };

    this.canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    this.canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', handleTouchEnd, { passive: true });
    this.canvas.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    if (this.padEl) {
      this.padEl.addEventListener('touchstart', handleTouchStart, { passive: true });
      this.padEl.addEventListener('touchmove', handleTouchMove, { passive: false });
      this.padEl.addEventListener('touchend', handleTouchEnd, { passive: true });
      this.padEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    }
  }

  togglePointerLock() {
    if (this.pointerLocked) {
      document.exitPointerLock?.();
    } else {
      try {
        this.canvas.requestPointerLock?.();
      } catch {
        // Ignore if browser rejects pointer lock
      }
    }
  }

  _addTrackballDelta(dx, dy, sensitivity = 1.0) {
    // Clamp per-event spike so huge mouse warps don't teleport velocity
    const cx = Math.max(-75, Math.min(75, dx));
    const cy = Math.max(-75, Math.min(75, dy));
    this.pendingImpX += cx * PHYSICS.TRACKBALL_IMPULSE * sensitivity;
    this.pendingImpZ += cy * PHYSICS.TRACKBALL_IMPULSE * sensitivity;

    this.padSpinX = (this.padSpinX + cx * 0.6) % 360;
    this.padSpinY = (this.padSpinY + cy * 0.6) % 360;
    if (this.sphereEl) {
      this.sphereEl.style.backgroundPosition = `${this.padSpinX}px ${this.padSpinY}px`;
    }
  }

  poll() {
    // 1. Keyboard screen-aligned axes
    let kx = 0;
    let kz = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) kx -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) kx += 1;
    if (this.keys.has('arrowup') || this.keys.has('w')) kz -= 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) kz += 1;
    if (kx !== 0 && kz !== 0) {
      kx *= Math.SQRT1_2;
      kz *= Math.SQRT1_2;
    }

    // 2. Gamepad analog stick + D-pad + buttons
    const gp = this.gamepadPoller.poll(1);
    let gx = 0, gz = 0;
    if (gp.pads[0]) {
      const pad = gp.pads[0];
      if (Math.hypot(pad.axisX, pad.axisY) > 0.14) {
        gx = pad.axisX;
        gz = pad.axisY;
      } else {
        if (pad.dir4.left) gx -= 1;
        if (pad.dir4.right) gx += 1;
        if (pad.dir4.up) gz -= 1;
        if (pad.dir4.down) gz += 1;
        if (gx !== 0 && gz !== 0) { gx *= Math.SQRT1_2; gz *= Math.SQRT1_2; }
      }

      if (pad.just('a') || pad.just('start')) this.onAction?.('start_or_confirm');
      if (pad.just('x')) this.onAction?.('camera');
      if (pad.just('y')) this.onAction?.('restart');
      if (pad.just('b') || pad.just('select')) this.onAction?.('escape');
    }

    let x = kx + gx;
    let z = kz + gz;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }

    // Consume trackball flick impulses
    const impulseX = this.pendingImpX;
    const impulseZ = this.pendingImpZ;
    this.pendingImpX = 0;
    this.pendingImpZ = 0;

    return {
      x,
      z,
      impulseX,
      impulseZ,
      gamepadCount: gp.count,
      gamepadBadge: gp.badgeText,
    };
  }

  rumble(strong = 0.4, weak = 0.2, durationMs = 110) {
    this.gamepadPoller.rumble?.(0, strong, weak, durationMs);
  }
}
