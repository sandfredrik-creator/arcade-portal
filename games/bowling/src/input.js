// BOWLING PRO 3D — Dual Flick Gesture, Keyboard/Power-Meter & Gamepad Input

import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';

export class BowlingInput {
  constructor(canvas, onLaunch, onAction) {
    this.canvas = canvas;
    this.onLaunch = onLaunch;
    this.onAction = onAction;

    this.gamepadPoller = new GamepadPoller();
    this.keys = new Set();

    // Active throw parameters (default gentle right-handed pocket hook)
    this.startX = 0.16;
    this.aimAngle = 0.011;
    this.spin = 4.2;
    this.power = 0.86;

    // Keyboard power charge bar state
    this.charging = false;
    this.chargeDir = 1;
    this.chargeVal = 0.82;
    this.chargeHoldTime = 0;

    // Pointer / Touch swipe tracking
    this.drag = null; // { id, sx, sy, lx, ly, mx, t0, mode }
    this.swipePreview = null;

    this._bindEvents();
  }

  resetDefaults() {
    this.startX = 0.16;
    this.aimAngle = 0.011;
    this.spin = 4.2;
    this.power = 0.86;
    this.charging = false;
    this.chargeVal = 0.86;
    this.drag = null;
    this.swipePreview = null;
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (k === 'c') this.onAction?.('cam');
        else if (k === 't') this.onAction?.('theme');
        else if (k === 'm') this.onAction?.('music');
        else if (k === 'n') this.onAction?.('mute');
        else if (k === 'p' || k === 'escape') this.onAction?.('pause');
        else if (k === ' ' || k === 'enter') {
          this.onAction?.('startOrChargeDown');
        }
      }
      this.keys.add(k);
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if ((k === ' ' || k === 'enter') && this.charging) {
        this._finishKeyboardCharge();
      }
    });

    // Pointer / Touch Flick to Bowl
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.canvas.setPointerCapture?.(e.pointerId);
      this.drag = {
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        lx: e.clientX,
        ly: e.clientY,
        midX: e.clientX,
        midSet: false,
        t0: performance.now(),
        startX0: this.startX,
        points: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
      };
      this.onAction?.('unlockAudio');
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const now = performance.now();
      this.drag.lx = e.clientX;
      this.drag.ly = e.clientY;
      this.drag.points.push({ x: e.clientX, y: e.clientY, t: now });
      if (this.drag.points.length > 24) this.drag.points.shift();

      const dyUp = this.drag.sy - e.clientY;
      const dx = e.clientX - this.drag.sx;

      if (dyUp < 24) {
        // Horizontal stance adjustment when sliding sideways along bottom
        this.startX = Math.max(-0.44, Math.min(0.44, this.drag.startX0 + dx / 280));
        this.swipePreview = null;
      } else {
        // Live flick aim & power preview!
        const dt = Math.max(0.06, (now - this.drag.t0) / 1000);
        const speedPx = dyUp / dt;
        const pwr = Math.max(0.42, Math.min(0.98, 0.35 + (speedPx / 1250) * 0.62));
        const aim = Math.max(-0.11, Math.min(0.11, (dx / Math.max(80, dyUp)) * 0.24));

        // Curve midpoint lateral deviation -> hook spin!
        const midPt = this.drag.points[Math.floor(this.drag.points.length * 0.5)] || this.drag.points[0];
        const expectedMidX = (this.drag.sx + e.clientX) * 0.5;
        const curvePx = midPt.x - expectedMidX;
        const derivedSpin = Math.max(-18, Math.min(18, (curvePx / 2.2) + this.spin * 0.5));

        this.aimAngle = aim;
        this.power = pwr;
        this.swipePreview = { startX: this.startX, aimAngle: aim, power: pwr, spin: derivedSpin };
      }
    });

    const endDrag = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const d = this.drag;
      this.drag = null;
      const dyUp = d.sy - e.clientY;
      const dx = e.clientX - d.sx;

      if (dyUp >= 46) {
        const recent = d.points[Math.max(0, d.points.length - 5)] || d.points[0];
        const segDt = Math.max(0.035, (performance.now() - recent.t) / 1000);
        const totalDt = Math.max(0.06, (performance.now() - d.t0) / 1000);
        const velY = Math.max(dyUp / totalDt, (recent.y - e.clientY) / segDt);

        const pwr = Math.max(0.44, Math.min(0.99, 0.36 + (velY / 1180) * 0.62));
        const aim = Math.max(-0.11, Math.min(0.11, (dx / Math.max(90, dyUp)) * 0.24));

        const midPt = d.points[Math.floor(d.points.length * 0.5)] || d.points[0];
        const expectedMidX = (d.sx + e.clientX) * 0.5;
        const curvePx = midPt.x - expectedMidX;
        const finalSpin = Math.max(-18, Math.min(18, curvePx * 0.45 + this.spin * 0.65));

        this.aimAngle = aim;
        this.power = pwr;
        this.swipePreview = null;
        this.onLaunch?.({
          startX: this.startX,
          aimAngle: aim,
          power: pwr,
          spin: finalSpin,
        });
      } else {
        this.swipePreview = null;
      }
    };

    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  startKeyboardCharge() {
    if (this.charging) return;
    this.charging = true;
    this.chargeVal = 0.65;
    this.chargeDir = 1;
    this.chargeHoldTime = 0;
  }

  _finishKeyboardCharge() {
    if (!this.charging) return;
    const quickTap = this.chargeHoldTime < 0.14;
    const finalPwr = quickTap ? 0.86 : this.chargeVal;
    this.charging = false;
    this.power = finalPwr;
    this.onLaunch?.({
      startX: this.startX,
      aimAngle: this.aimAngle,
      power: finalPwr,
      spin: this.spin,
    });
  }

  update(dt, canAim) {
    const gp = this.gamepadPoller.poll(2);
    const pad0 = gp.pads[0];

    if (pad0) {
      if (pad0.just('start') || pad0.just('b')) this.onAction?.('pause');
      if (pad0.just('y')) this.onAction?.('cam');
      if (pad0.just('x')) this.onAction?.('theme');
    }

    if (!canAim) {
      this.charging = false;
      return { gp, charging: false, chargeVal: this.chargeVal };
    }

    // Stance X (ArrowLeft/Right or A/D or Pad D-Pad/Stick)
    let moveX = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) moveX -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) moveX += 1;
    if (pad0) {
      if (pad0.dir4.left) moveX -= 1;
      if (pad0.dir4.right) moveX += 1;
      if (Math.abs(pad0.axes?.[0] || 0) > 0.2) moveX += pad0.axes[0];
    }
    this.startX = Math.max(-0.44, Math.min(0.44, this.startX + moveX * 0.62 * dt));

    // Aim angle (Q / E or ArrowUp / ArrowDown adjusts slightly? Let Q/E + Right stick aim, Up/Down fine-tune aim)
    let aimDelta = 0;
    if (this.keys.has('q')) aimDelta -= 1;
    if (this.keys.has('e')) aimDelta += 1;
    this.aimAngle = Math.max(-0.12, Math.min(0.12, this.aimAngle + aimDelta * 0.22 * dt));

    // Hook Spin (Z / X or L1 / R1)
    let spinDelta = 0;
    if (this.keys.has('z')) spinDelta += 1; // Left hook (+spin curves left? Wait: in physics -spinY curves +X; let's match natural sign)
    if (this.keys.has('x')) spinDelta -= 1;
    if (pad0) {
      if (pad0.held('l1')) spinDelta += 1;
      if (pad0.held('r1')) spinDelta -= 1;
    }
    this.spin = Math.max(-18, Math.min(18, this.spin + spinDelta * 22 * dt));

    // Power Charge Oscillation
    if (this.charging) {
      this.chargeHoldTime += dt;
      this.chargeVal += this.chargeDir * 1.15 * dt;
      if (this.chargeVal >= 1.0) {
        this.chargeVal = 1.0;
        this.chargeDir = -1;
      } else if (this.chargeVal <= 0.35) {
        this.chargeVal = 0.35;
        this.chargeDir = 1;
      }
      this.power = this.chargeVal;
    }

    if (pad0?.just('a')) {
      if (!this.charging) this.startKeyboardCharge();
    } else if (pad0 && !pad0.held('a') && this.charging && !this.keys.has(' ') && !this.keys.has('enter')) {
      this._finishKeyboardCharge();
    }

    return {
      gp,
      charging: this.charging,
      chargeVal: this.chargeVal,
      activeParams: this.swipePreview || {
        startX: this.startX,
        aimAngle: this.aimAngle,
        power: this.power,
        spin: this.spin,
      },
    };
  }
}
