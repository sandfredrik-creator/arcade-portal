// Unified Gamepad Adapter — Full 8BitDo Bluetooth (X-Input, Switch, DirectInput, macOS/Android)
// + Standard & Hat-Switch (axes[9]) + Linux/ChromeOS D-Pad Axes (axes[6..7]) normalization.

const EIGHT_BIT_DO_RE = /8bitdo|2dc8|sf30|sn30|m30|pro\s?2|zero\s?2|lite|ultimate|arcade\s?stick|pro\s?controller/i;
const RETRO_PAD_RE = /snes|nes|retrolink|buffalo|retro-bit|mayflash|hori|dragonrise|usb\s*gamepad/i;

// Hat-Switch (axes[9]) maps 8 positions symmetrically across [-1, 1]:
// k = 0: UP (-1.00), 1: UP-RIGHT (-0.714), 2: RIGHT (-0.429), 3: DOWN-RIGHT (-0.143),
// 4: DOWN (+0.143), 5: DOWN-LEFT (+0.429), 6: LEFT (+0.714), 7: UP-LEFT (+1.00)
const HAT_DIRECTIONS = [
  { up: true, down: false, left: false, right: false },
  { up: true, down: false, left: false, right: true },
  { up: false, down: false, left: false, right: true },
  { up: false, down: true, left: false, right: true },
  { up: false, down: true, left: false, right: false },
  { up: false, down: true, left: true, right: false },
  { up: false, down: false, left: true, right: false },
  { up: true, down: false, left: true, right: false },
];

const STANDARD_MAP = {
  a: [0],
  b: [1],
  x: [2],
  y: [3],
  l1: [4],
  r1: [5],
  l2: [6],
  r2: [7],
  select: [8],
  start: [9],
  l3: [10],
  r3: [11],
  home: [16],
  capture: [17],
};

// 8BitDo Bluetooth DirectInput / Android / macOS / unmapped Switch Pro layout
const DINPUT_12_MAP = {
  a: [0],
  b: [1],
  x: [3, 2],
  y: [4],
  l1: [6],
  r1: [7],
  l2: [8],
  r2: [9],
  select: [10],
  start: [11],
  l3: [13],
  r3: [14],
  home: [12, 15, 16],
  capture: [17],
};

// Classic 8–11 button retro Bluetooth/USB pads
const RETRO_MAP = {
  a: [0],
  b: [1],
  x: [2],
  y: [3],
  l1: [4],
  r1: [5],
  l2: [6],
  r2: [7],
  select: [8],
  start: [9],
  l3: [10],
  r3: [11],
  home: [12, 16],
  capture: [],
};

const LOGICAL_BUTTONS = [
  'a', 'b', 'x', 'y',
  'l1', 'r1', 'l2', 'r2',
  'select', 'start',
  'l3', 'r3',
  'home', 'capture',
];

export function is8BitDoPad(pad) {
  return Boolean(pad && EIGHT_BIT_DO_RE.test(pad.id || ''));
}

export function isRetroPad(pad) {
  return Boolean(pad && RETRO_PAD_RE.test(pad.id || ''));
}

export function getConnectedGamepads() {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  const raw = navigator.getGamepads();
  if (!raw) return [];
  const list = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    if (!p || !p.connected) continue;
    const btnLen = p.buttons ? p.buttons.length : 0;
    const axLen = p.axes ? p.axes.length : 0;
    if (btnLen < 4 && axLen < 2) continue;
    list.push(p);
  }
  list.sort((a, b) => a.index - b.index);
  return list;
}

export function formatGamepadBadge(pads) {
  if (!pads || pads.length === 0) return '';
  if (pads.length === 1) return is8BitDoPad(pads[0]) ? '8BITDO' : '1 PAD';
  return `${pads.length} PADS`;
}

export function decodeHatSwitch(val) {
  if (typeof val !== 'number' || !Number.isFinite(val) || Math.abs(val) > 1.15) {
    return { up: false, down: false, left: false, right: false };
  }
  for (let k = 0; k < 8; k++) {
    const target = k * (2 / 7) - 1;
    if (Math.abs(val - target) <= 0.13) {
      return { ...HAT_DIRECTIONS[k] };
    }
  }
  return { up: false, down: false, left: false, right: false };
}

function getButtonMap(pad) {
  if (pad.mapping === 'standard') return STANDARD_MAP;
  if (pad.buttons && pad.buttons.length >= 12) return DINPUT_12_MAP;
  return RETRO_MAP;
}

function isRawButtonDown(buttons, idx, isTrigger) {
  const btn = buttons && buttons[idx];
  if (!btn) return false;
  return Boolean(btn.pressed || btn.value > (isTrigger ? 0.35 : 0.5));
}

export function readCanonicalPad(pad) {
  const buttons = pad.buttons || [];
  const axes = pad.axes || [];
  const map = getButtonMap(pad);
  const btnStates = {};

  for (const name of LOGICAL_BUTTONS) {
    const isTrig = name === 'l2' || name === 'r2';
    const indices = map[name] || [];
    let pressed = false;
    for (let i = 0; i < indices.length; i++) {
      if (isRawButtonDown(buttons, indices[i], isTrig)) {
        pressed = true;
        break;
      }
    }
    btnStates[name] = pressed;
  }

  // Merge D-Pad from:
  // 1) Standard buttons 12..15 (guard against 8BitDo DirectInput where 12/13/14 are Home/L3/R3!)
  const hasStdDpad = pad.mapping === 'standard' || (buttons.length >= 16 && axes.length < 10 && !is8BitDoPad(pad));
  const dpad = {
    up: hasStdDpad ? isRawButtonDown(buttons, 12, false) : false,
    down: hasStdDpad ? isRawButtonDown(buttons, 13, false) : false,
    left: hasStdDpad ? isRawButtonDown(buttons, 14, false) : false,
    right: hasStdDpad ? isRawButtonDown(buttons, 15, false) : false,
  };

  // 2) 8BitDo / DirectInput POV Hat-Switch on axes[9]
  if (axes.length >= 10) {
    const hat = decodeHatSwitch(axes[9]);
    dpad.up = dpad.up || hat.up;
    dpad.down = dpad.down || hat.down;
    dpad.left = dpad.left || hat.left;
    dpad.right = dpad.right || hat.right;
  }

  // 3) Linux/ChromeOS DirectInput D-pad axes on axes[6]/axes[7]
  if (pad.mapping !== 'standard' && axes.length === 8) {
    if (axes[7] < -0.5) dpad.up = true;
    else if (axes[7] > 0.5) dpad.down = true;
    if (axes[6] < -0.5) dpad.left = true;
    else if (axes[6] > 0.5) dpad.right = true;
  }

  // Left analog stick (axes[0], axes[1]) — never touch axes[3]/axes[4] which rest at -1 on D-Input!
  const rawLx = axes.length >= 1 ? (axes[0] || 0) : 0;
  const rawLy = axes.length >= 2 ? (axes[1] || 0) : 0;
  const lMag = Math.hypot(rawLx, rawLy);
  const lx = lMag > 0.22 ? rawLx : 0;
  const ly = lMag > 0.22 ? rawLy : 0;

  // Combined continuous move vector [-1, 1]
  const move = {
    x: dpad.left ? -1 : dpad.right ? 1 : lx,
    y: dpad.up ? -1 : dpad.down ? 1 : ly,
  };

  // Snapped 4-way digital direction (D-Pad/Hat first, then Left Stick with 0.30 deadzone)
  const dir4 = { up: false, down: false, left: false, right: false };
  if (dpad.up || dpad.down || dpad.left || dpad.right) {
    if (dpad.left && !dpad.right) dir4.left = true;
    else if (dpad.right && !dpad.left) dir4.right = true;
    else if (dpad.up && !dpad.down) dir4.up = true;
    else if (dpad.down && !dpad.up) dir4.down = true;
  } else if (lMag > 0.30) {
    if (Math.abs(rawLx) > Math.abs(rawLy)) {
      if (rawLx < 0) dir4.left = true;
      else dir4.right = true;
    } else {
      if (rawLy < 0) dir4.up = true;
      else dir4.down = true;
    }
  }

  return { btnStates, dpad, lx, ly, move, dir4 };
}

export class GamepadPoller {
  constructor() {
    this.prevBtns = new Map(); // slot -> Map<name, boolean>
    this.prevDir4 = new Map(); // slot -> { up, down, left, right }
  }

  _getPrevBtnMap(slot) {
    let m = this.prevBtns.get(slot);
    if (!m) {
      m = new Map();
      this.prevBtns.set(slot, m);
    }
    return m;
  }

  _getPrevDir(slot) {
    let d = this.prevDir4.get(slot);
    if (!d) {
      d = { up: false, down: false, left: false, right: false };
      this.prevDir4.set(slot, d);
    }
    return d;
  }

  reset(slot = null) {
    if (slot === null) {
      this.prevBtns.clear();
      this.prevDir4.clear();
    } else {
      this.prevBtns.delete(slot);
      this.prevDir4.delete(slot);
    }
  }

  syncHeld(maxPads = 2) {
    const rawPads = getConnectedGamepads();
    for (let slot = 0; slot < maxPads; slot++) {
      const pad = rawPads[slot];
      if (!pad) {
        this.reset(slot);
        continue;
      }
      const { btnStates, dir4 } = readCanonicalPad(pad);
      const prevBtn = this._getPrevBtnMap(slot);
      for (const name of LOGICAL_BUTTONS) {
        prevBtn.set(name, Boolean(btnStates[name]));
      }
      this.prevDir4.set(slot, { ...dir4 });
    }
  }

  poll(maxPads = 1) {
    const rawPads = getConnectedGamepads();
    const badgeText = formatGamepadBadge(rawPads);
    const pads = [];

    for (let slot = 0; slot < maxPads; slot++) {
      const raw = rawPads[slot];
      if (!raw) {
        this.reset(slot);
        continue;
      }

      const { btnStates, dpad, lx, ly, move, dir4 } = readCanonicalPad(raw);
      const prevBtn = this._getPrevBtnMap(slot);
      const prevDir = this._getPrevDir(slot);

      const justMap = {};
      let anyJust = false;
      for (const name of LOGICAL_BUTTONS) {
        const cur = Boolean(btnStates[name]);
        const was = Boolean(prevBtn.get(name));
        justMap[name] = cur && !was;
        if (justMap[name]) anyJust = true;
        prevBtn.set(name, cur);
      }

      const justDir = {
        up: dir4.up && !prevDir.up,
        down: dir4.down && !prevDir.down,
        left: dir4.left && !prevDir.left,
        right: dir4.right && !prevDir.right,
      };
      this.prevDir4.set(slot, { ...dir4 });

      const entry = {
        raw,
        index: raw.index,
        id: raw.id || 'GAMEPAD',
        is8BitDo: is8BitDoPad(raw),
        lx,
        ly,
        dpad,
        move,
        dir4,
        justDir,
        down: (name) => Boolean(btnStates[name]),
        just: (name) => Boolean(justMap[name]),
        anyJustPressed: () => anyJust,
        rumble: (duration, strong, weak) => {
          if (!raw.vibrationActuator) return;
          try {
            raw.vibrationActuator.playEffect('dual-rumble', {
              startDelay: 0,
              duration,
              strongMagnitude: strong,
              weakMagnitude: weak,
            }).catch(() => {});
          } catch {
            // ignore unsupported rumble
          }
        },
      };

      pads.push(entry);
    }

    return { pads, count: rawPads.length, badgeText };
  }

  rumbleAll(duration, strong, weak) {
    for (const pad of getConnectedGamepads()) {
      if (!pad.vibrationActuator) continue;
      try {
        pad.vibrationActuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          strongMagnitude: strong,
          weakMagnitude: weak,
        }).catch(() => {});
      } catch {
        // ignore unsupported rumble
      }
    }
  }
}
