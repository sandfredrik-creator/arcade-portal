// SPACE INVADERS 3D — Entry Point, Hybrid Controls (Mouse/Keyboard/Touch Glide/Gamepad) & Cabinet Bridge

import {
  initCabinetBridge,
  notifyMusicSync,
  notifyMuteSync,
  returnToArcade,
} from '../../../shared/bridge/cabinetBridge.js';
import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';
import { ARENA_W } from './constants.js';
import { InvadersAudio } from './audio.js';
import { InvadersGame } from './game.js';
import { InvadersRenderer } from './renderer.js';

const params = new URLSearchParams(window.location.search);
const isPortalDemo = params.get('demo') === '1';

const canvas = document.getElementById('game-canvas');
const popupLayer = document.getElementById('popup-layer');

const elScore = document.getElementById('hud-score');
const elHigh = document.getElementById('hud-high');
const elWave = document.getElementById('hud-wave');
const elLives = document.getElementById('hud-lives');
const elPadBadge = document.getElementById('gamepad-badge');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovGameOver = document.getElementById('overlay-gameover');
const bannerEl = document.getElementById('wave-banner');

const btnArcade = document.getElementById('btn-arcade');
const btnCam = document.getElementById('btn-cam');
const btnMusic = document.getElementById('btn-music');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');

const glidePad = document.getElementById('glide-pad');
const btnTouchFire = document.getElementById('btn-touch-fire');

const audio = new InvadersAudio();
const renderer = new InvadersRenderer(canvas);
const gamepadPoller = new GamepadPoller();

function syncAudioButtons() {
  if (btnMusic) {
    btnMusic.textContent = audio.musicMuted ? 'BGM OFF' : 'BGM ON';
    btnMusic.classList.toggle('muted', audio.musicMuted);
  }
  if (btnMute) {
    btnMute.textContent = audio.muted ? 'SFX OFF' : 'SFX ON';
    btnMute.classList.toggle('muted', audio.muted);
  }
}

initCabinetBridge({
  onMusicChange: (muted) => {
    audio.setMusicMuted(muted);
    syncAudioButtons();
  },
});
syncAudioButtons();

const ui = {
  showOverlay(name) {
    ovTitle?.classList.toggle('active', name === 'title');
    ovPause?.classList.toggle('active', name === 'pause');
    ovGameOver?.classList.toggle('active', name === 'gameover');
  },
  showBanner(title, sub) {
    if (!bannerEl) return;
    document.getElementById('banner-title').textContent = title;
    document.getElementById('banner-sub').textContent = sub;
    bannerEl.classList.add('active');
  },
  hideBanner() {
    bannerEl?.classList.remove('active');
  },
  updateHud({ score, hiScore, wave, lives }) {
    if (elScore) elScore.textContent = String(Math.floor(score)).padStart(6, '0');
    if (elHigh) elHigh.textContent = String(Math.floor(hiScore)).padStart(6, '0');
    if (elWave) elWave.textContent = String(wave).padStart(2, '0');
    if (elLives) {
      elLives.innerHTML = '';
      for (let i = 0; i < Math.max(0, lives); i++) {
        const pip = document.createElement('span');
        pip.className = 'life-pip';
        elLives.appendChild(pip);
      }
    }
  },
  showGameOver({ score, hiScore, wave }) {
    document.getElementById('go-score').textContent = String(Math.floor(score)).padStart(6, '0');
    document.getElementById('go-high').textContent = String(Math.floor(hiScore)).padStart(6, '0');
    document.getElementById('go-wave').textContent = String(wave).padStart(2, '0');
    this.showOverlay('gameover');
  },
  spawnPopup(text, sx, sy, color = '#ffe229') {
    if (!popupLayer) return;
    const el = document.createElement('div');
    el.className = 'score-popup';
    el.textContent = text;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.style.color = color;
    popupLayer.appendChild(el);
    setTimeout(() => el.remove(), 820);
  },
};

const game = new InvadersGame({
  renderer,
  audio,
  ui,
  isPortalDemo,
  onRumble: (s, w, ms) => gamepadPoller.rumble?.(0, s, w, ms),
});

// === HYBRID INPUT STATE (Keyboard + Mouse + Touch Glide Pad + Gamepad) ===
const keys = new Set();
let pointerTargetX = null;
let mouseFireHeld = false;
let touchFireHeld = false;
let fireQueued = false;

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
    e.preventDefault();
  }
  keys.add(k);
  if (k === 'arrowleft' || k === 'arrowright' || k === 'a' || k === 'd') {
    pointerTargetX = null; // Keyboard cleanly takes over from mouse pointer
  }

  if (e.repeat) return;
  if (isPortalDemo && (k === 'enter' || k === ' ' || k === 'escape')) {
    returnToArcade();
    return;
  }

  if (k === ' ' || k === 'enter') {
    if (game.state === 'attract' || game.state === 'gameover') {
      game.startNewGame();
    } else if (game.state === 'paused') {
      game.togglePause();
    } else {
      fireQueued = true;
    }
  } else if (k === 'arrowup' || k === 'w' || k === 'z') {
    fireQueued = true;
  } else if (k === 'v') {
    const mode = renderer.toggleViewMode();
    if (btnCam) btnCam.textContent = mode.toUpperCase();
    audio.playUiClick();
  } else if (k === 'p') {
    game.togglePause();
  } else if (k === 'm') {
    const m = audio.toggleMusic();
    notifyMusicSync(m);
    syncAudioButtons();
  } else if (k === 'n') {
    const m = audio.toggleMute();
    notifyMuteSync(m);
    syncAudioButtons();
  } else if (k === 'escape') {
    if (game.state === 'playing' || game.state === 'paused') game.togglePause();
    else returnToArcade();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  keys.clear();
  mouseFireHeld = false;
  touchFireHeld = false;
});

// Mouse pointer steering & click-to-fire on canvas (matches Arkanoid!)
canvas.addEventListener('mousemove', (e) => {
  if (game.state === 'playing') {
    pointerTargetX = renderer.screenToArenaX(e.clientX, e.clientY);
  }
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (isPortalDemo) { returnToArcade(); return; }
  if (game.state === 'playing') {
    pointerTargetX = renderer.screenToArenaX(e.clientX, e.clientY);
    mouseFireHeld = true;
    fireQueued = true;
  }
});
window.addEventListener('mouseup', () => { mouseFireHeld = false; });

// Touch Glide Pad (ergonomic mobile/iPad bottom dock matching Arkanoid!)
let glideTouchId = null;
const updateGlideX = (clientX) => {
  if (!glidePad) return;
  const rect = glidePad.getBoundingClientRect();
  const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  pointerTargetX = 0.85 + frac * (ARENA_W - 1.7);
};

glidePad?.addEventListener('touchstart', (e) => {
  if (glideTouchId !== null) return;
  const t = e.changedTouches[0];
  if (!t) return;
  glideTouchId = t.identifier;
  updateGlideX(t.clientX);
}, { passive: true });

glidePad?.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === glideTouchId) {
      e.preventDefault();
      updateGlideX(t.clientX);
      break;
    }
  }
}, { passive: false });

const clearGlide = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === glideTouchId) { glideTouchId = null; break; }
  }
};
glidePad?.addEventListener('touchend', clearGlide, { passive: true });
glidePad?.addEventListener('touchcancel', clearGlide, { passive: true });

btnTouchFire?.addEventListener('touchstart', (e) => {
  e.preventDefault();
  audio.unlock();
  if (game.state === 'attract' || game.state === 'gameover') {
    game.startNewGame();
  } else {
    touchFireHeld = true;
    fireQueued = true;
  }
}, { passive: false });
btnTouchFire?.addEventListener('touchend', () => { touchFireHeld = false; }, { passive: true });
btnTouchFire?.addEventListener('touchcancel', () => { touchFireHeld = false; }, { passive: true });

// Direct touch drag on canvas also steers smoothly
canvas.addEventListener('touchstart', (e) => {
  if (isPortalDemo) { returnToArcade(); return; }
  const t = e.changedTouches[0];
  if (t && game.state === 'playing') {
    pointerTargetX = renderer.screenToArenaX(t.clientX, t.clientY);
  }
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  const t = e.changedTouches[0];
  if (t && game.state === 'playing') {
    e.preventDefault();
    pointerTargetX = renderer.screenToArenaX(t.clientX, t.clientY);
  }
}, { passive: false });

// UI Button Bindings
document.getElementById('btn-start')?.addEventListener('click', () => {
  audio.playUiClick();
  game.startNewGame();
});
document.getElementById('btn-resume')?.addEventListener('click', () => {
  audio.playUiClick();
  game.togglePause();
});
document.getElementById('btn-restart-pause')?.addEventListener('click', () => {
  audio.playUiClick();
  game.startNewGame();
});
document.getElementById('btn-pause-menu')?.addEventListener('click', () => returnToArcade());
document.getElementById('btn-play-again')?.addEventListener('click', () => {
  audio.playUiClick();
  game.startNewGame();
});
document.getElementById('btn-go-menu')?.addEventListener('click', () => returnToArcade());

btnArcade?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  returnToArcade();
});
btnCam?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  const mode = renderer.toggleViewMode();
  btnCam.textContent = mode.toUpperCase();
  audio.playUiClick();
});
btnMusic?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  const m = audio.toggleMusic();
  notifyMusicSync(m);
  syncAudioButtons();
});
btnMute?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  const m = audio.toggleMute();
  notifyMuteSync(m);
  syncAudioButtons();
});
btnPause?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  game.togglePause();
});

if (isPortalDemo) {
  window.addEventListener('pointerdown', () => returnToArcade(), { once: true });
}

// Main RAF Loop
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Poll Gamepad
  const gp = gamepadPoller.poll(1);
  if (elPadBadge) {
    elPadBadge.classList.toggle('hidden', gp.count === 0);
    if (gp.count > 0) elPadBadge.textContent = gp.badgeText;
  }

  let move = 0;
  if (keys.has('arrowleft') || keys.has('a')) move -= 1;
  if (keys.has('arrowright') || keys.has('d')) move += 1;

  let gpFire = false;
  if (gp.pads[0]) {
    const pad = gp.pads[0];
    if (Math.abs(pad.axisX) > 0.16) {
      move = pad.axisX;
      pointerTargetX = null;
    } else if (pad.dir4.left) {
      move = -1;
      pointerTargetX = null;
    } else if (pad.dir4.right) {
      move = 1;
      pointerTargetX = null;
    }
    if (pad.just('a') || pad.just('start')) {
      if (game.state === 'attract' || game.state === 'gameover') game.startNewGame();
      else if (game.state === 'paused') game.togglePause();
      else gpFire = true;
    }
    if (pad.held('a') || pad.held('r2')) gpFire = true;
    if (pad.just('x')) {
      const mode = renderer.toggleViewMode();
      if (btnCam) btnCam.textContent = mode.toUpperCase();
      audio.playUiClick();
    }
    if (pad.just('b') || pad.just('select')) {
      if (game.state === 'playing' || game.state === 'paused') game.togglePause();
      else returnToArcade();
    }
  }

  const keyFire = keys.has(' ') || keys.has('arrowup') || keys.has('w') || keys.has('z');
  const fire = fireQueued || keyFire || mouseFireHeld || touchFireHeld || gpFire;
  fireQueued = false;

  game.step(dt, { move, targetX: pointerTargetX, fire });
}
requestAnimationFrame(loop);
