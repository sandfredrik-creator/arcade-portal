// Isometric Arkanoid — Unified Cabinet Entry, Loop, Responsive Viewport, & Multi-Device + Gamepad Controls

import { PLAYFIELD_W } from './constants.js';
import { ROUNDS } from './levels.js';
import { IsoProjection } from './projection.js';
import { ArcadeAudio } from './audio.js';
import { IsoRenderer } from './renderer.js';
import { ArkanoidGame } from './game.js';
import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';

const CABINET_CRT_KEY = 'iso_arcade_crt_v1';

const canvas = document.getElementById('game-canvas');
const canvasWrap = document.getElementById('canvas-wrap');

const projection = new IsoProjection();
const renderer = new IsoRenderer(canvas, projection);
const audio = new ArcadeAudio();
audio.preload();

// Sync CRT preference with parent arcade cabinet
function readCabinetCrt() {
  try {
    const v = localStorage.getItem(CABINET_CRT_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}
// When embedded inside the parent cabinet, parent already renders the glass CRT overlay,
// so keep renderer.crtEnabled synced only for standalone use (or subtle phosphor scanline tint).
const IS_EMBEDDED = window.self !== window.top;
let cabinetCrtOn = readCabinetCrt();
renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;

// HUD elements
const elScore = document.getElementById('hud-score');
const elHigh = document.getElementById('hud-high');
const elRound = document.getElementById('hud-round');
const elLives = document.getElementById('hud-lives');
const elMode = document.getElementById('hud-mode');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovGameOver = document.getElementById('overlay-gameover');

const elGoScore = document.getElementById('go-score');
const elGoHigh = document.getElementById('go-high');
const elGoRound = document.getElementById('go-round');

const elTitleRound = document.getElementById('title-round-val');
const elTouchActionBtn = document.getElementById('btn-touch-action');
const elTouchActionLabel = document.getElementById('touch-action-label');

const btnArcade = document.getElementById('btn-arcade');
const btnCam = document.getElementById('btn-cam');
const btnCrt = document.getElementById('btn-crt');
const btnMusic = document.getElementById('btn-music');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const gamepadBadge = document.getElementById('gamepad-badge');

const glidePad = document.getElementById('glide-pad');

let selectedStartRound = 1;

function padScore(n) {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

function padRound(n) {
  return String(n).padStart(2, '0');
}

function renderLivesPips(container, count) {
  const shown = Math.max(0, Math.min(7, count));
  let html = '';
  for (let i = 0; i < shown; i++) {
    html += '<span class="vaus-pip"></span>';
  }
  container.innerHTML = html;
}

const MODE_LABELS = {
  E: 'EXPAND',
  L: 'LASER',
  C: 'CATCH',
};

function returnToArcade() {
  audio.playUiClick?.();
  if (IS_EMBEDDED) {
    window.parent?.postMessage({ type: 'RETURN_TO_ARCADE' }, '*');
  } else {
    window.location.href = '../../index.html';
  }
}

function updateHud(hud) {
  const sStr = padScore(hud.score);
  const hStr = padScore(hud.highScore);
  const rStr = padRound(hud.round);

  if (elScore) elScore.textContent = sStr;
  if (elHigh) elHigh.textContent = hStr;
  if (elRound) elRound.textContent = rStr;
  if (elLives) renderLivesPips(elLives, hud.lives);

  if (elMode) {
    if (hud.breakGateOpen) {
      elMode.textContent = 'WARP OPEN';
      elMode.className = 'mode-tag mode-W';
    } else if (hud.ballCount > 1) {
      elMode.textContent = `MULTI ×${hud.ballCount}`;
      elMode.className = 'mode-tag mode-D';
    } else if (MODE_LABELS[hud.vausMode]) {
      elMode.textContent = MODE_LABELS[hud.vausMode];
      elMode.className = `mode-tag mode-${hud.vausMode}`;
    } else {
      elMode.textContent = '';
      elMode.className = 'mode-tag hidden';
    }
  }

  // Update mobile touch action button contextually
  if (elTouchActionLabel && elTouchActionBtn) {
    if (hud.vausMode === 'L' && !hud.hasStuckBall) {
      elTouchActionLabel.textContent = 'FIRE';
      elTouchActionBtn.classList.add('laser-active');
    } else {
      elTouchActionLabel.textContent = hud.hasStuckBall ? 'LAUNCH' : 'ACTION';
      elTouchActionBtn.classList.remove('laser-active');
    }
  }

  // Overlays
  ovTitle?.classList.toggle('active', hud.phase === 'title');
  ovPause?.classList.toggle('active', hud.phase === 'paused');
  ovGameOver?.classList.toggle('active', hud.phase === 'gameover');

  if (hud.phase === 'gameover') {
    if (elGoScore) elGoScore.textContent = sStr;
    if (elGoHigh) elGoHigh.textContent = hStr;
    if (elGoRound) elGoRound.textContent = rStr;
  }
}

const game = new ArkanoidGame(audio, updateHud);
window.__arcadeMusic = audio.music;
let lastMusicPhase = null;

function restartArkanoidMusic() {
  if (IS_IDLE_DEMO) return;
  audio.unlock();
  audio.music.setIntensity(0);
  audio.music.play('arkanoid', { restart: true });
  lastMusicPhase = game.state.phase;
}

function syncMusicForState() {
  if (IS_IDLE_DEMO) return;
  const st = game.state;
  const ph = st.phase;
  if (ph !== lastMusicPhase) {
    const prev = lastMusicPhase;
    lastMusicPhase = ph;
    if (ph === 'title') {
      audio.music.stop();
    } else if (ph === 'paused') {
      audio.music.setPaused(true);
    } else if (prev === 'paused') {
      audio.music.setPaused(false);
    } else if (ph === 'round_clear' || ph === 'warping') {
      audio.music.playStinger('clear', 'arkanoid');
    } else if (ph === 'gameover') {
      audio.music.playStinger('gameover', 'arkanoid');
    } else if (ph === 'round_intro' || ph === 'playing') {
      if (prev === 'title' || prev === 'gameover' || prev === 'round_clear' || prev === 'warping' || prev === null) {
        audio.music.setIntensity(0);
        audio.music.play('arkanoid', { restart: true });
      }
    }
  }
  if (ph === 'playing') {
    audio.music.setIntensity(st.breakableRemaining <= 6 || st.balls.length >= 2 ? 1 : 0);
  }
}

// Round selector on title screen
function refreshRoundPicker() {
  if (elTitleRound) elTitleRound.textContent = `ROUND ${padRound(selectedStartRound)}`;
}
refreshRoundPicker();

document.getElementById('btn-round-prev')?.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick?.();
  selectedStartRound = selectedStartRound <= 1 ? ROUNDS.length : selectedStartRound - 1;
  refreshRoundPicker();
});

document.getElementById('btn-round-next')?.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick?.();
  selectedStartRound = selectedStartRound >= ROUNDS.length ? 1 : selectedStartRound + 1;
  refreshRoundPicker();
});

// Start / Resume / Restart / Menu buttons
document.getElementById('btn-start')?.addEventListener('click', () => {
  game.startNewGame(selectedStartRound);
  restartArkanoidMusic();
});

document.getElementById('btn-resume')?.addEventListener('click', () => {
  audio.playUiClick?.();
  game.togglePause();
});

document.getElementById('btn-restart-pause')?.addEventListener('click', () => {
  game.startNewGame(1);
  restartArkanoidMusic();
});

document.getElementById('btn-play-again')?.addEventListener('click', () => {
  game.startNewGame(1);
  restartArkanoidMusic();
});

btnArcade?.addEventListener('click', returnToArcade);
document.getElementById('btn-pause-menu')?.addEventListener('click', returnToArcade);
document.getElementById('btn-go-menu')?.addEventListener('click', returnToArcade);

// Camera, Sound, CRT, Pause toggles
function syncToggleLabels() {
  const camLabel = projection.mode === 'iso' ? 'ISO' : 'TILT';
  if (btnCam) btnCam.textContent = camLabel;

  if (btnMusic) {
    btnMusic.textContent = audio.musicMuted ? 'BGM OFF' : 'BGM ON';
    btnMusic.classList.toggle('muted', audio.musicMuted);
  }

  if (btnMute) {
    btnMute.textContent = audio.muted ? 'SFX OFF' : 'SFX ON';
    btnMute.classList.toggle('muted', audio.muted);
  }

  if (btnCrt) {
    btnCrt.textContent = cabinetCrtOn ? 'CRT ON' : 'CRT OFF';
    btnCrt.classList.toggle('active', cabinetCrtOn);
  }
}
syncToggleLabels();

function toggleCamera() {
  audio.unlock();
  audio.playUiClick?.();
  projection.toggleMode();
  syncToggleLabels();
}

function toggleMusic() {
  audio.unlock();
  const muted = audio.toggleMusic();
  window.parent?.postMessage({ type: 'CABINET_MUSIC_SYNC', muted }, '*');
  syncToggleLabels();
}

function toggleMute() {
  audio.unlock();
  const muted = audio.toggleMute();
  window.parent?.postMessage({ type: 'CABINET_MUTE_SYNC', muted }, '*');
  syncToggleLabels();
}

function toggleCrt() {
  audio.unlock();
  audio.playUiClick?.();
  cabinetCrtOn = !cabinetCrtOn;
  try {
    localStorage.setItem(CABINET_CRT_KEY, cabinetCrtOn ? '1' : '0');
  } catch { /* ignore */ }
  renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;
  if (IS_EMBEDDED) {
    window.parent?.postMessage({ type: 'CABINET_CRT_TOGGLE' }, '*');
  }
  syncToggleLabels();
}

window.addEventListener('message', (e) => {
  if (!e.data) return;
  if (e.data.type === 'CABINET_CRT') {
    cabinetCrtOn = Boolean(e.data.enabled);
    renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;
    syncToggleLabels();
  } else if (e.data.type === 'CABINET_MUSIC') {
    audio.setMusicMuted(Boolean(e.data.muted));
    syncToggleLabels();
  }
});

btnCam?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleCamera(); });
btnMusic?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMusic(); });
btnMute?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });
btnCrt?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleCrt(); });
btnPause?.addEventListener('click', (e) => { e.currentTarget.blur(); game.togglePause(); });

// ==================== RESPONSIVE RESIZING ====================
function handleResize() {
  const rect = canvasWrap.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    // Extra top clearance for centered top HUD & slight bottom clearance for service bar
    renderer.resize(rect.width, rect.height);
  }
}

const resizeObs = new ResizeObserver(handleResize);
resizeObs.observe(canvasWrap);
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
handleResize();

// ==================== KEYBOARD CONTROLS (PC) ====================
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp', 'Enter'].includes(e.code)) {
    e.preventDefault();
  }

  if (game.state.phase === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      audio.unlock();
      audio.playUiClick?.();
      selectedStartRound = selectedStartRound <= 1 ? ROUNDS.length : selectedStartRound - 1;
      refreshRoundPicker();
      return;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      audio.unlock();
      audio.playUiClick?.();
      selectedStartRound = selectedStartRound >= ROUNDS.length ? 1 : selectedStartRound + 1;
      refreshRoundPicker();
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!e.repeat) { game.startNewGame(selectedStartRound); restartArkanoidMusic(); }
      return;
    }
    if (e.code === 'Escape') {
      returnToArcade();
      return;
    }
  }

  if (game.state.phase === 'gameover') {
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      game.startNewGame(1);
      restartArkanoidMusic();
      return;
    }
  }

  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.keys.right = true;

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    if (!e.repeat) game.triggerAction();
    game.autoFireHeld = true;
  }

  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!e.repeat) game.togglePause();
  }
  if (e.code === 'KeyM' && !e.repeat) toggleMusic();
  if (e.code === 'KeyN' && !e.repeat) toggleMute();
  if ((e.code === 'KeyV' || e.code === 'KeyC') && !e.repeat) toggleCamera();
  if (e.code === 'KeyG' && !e.repeat) toggleCrt();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.keys.right = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    game.autoFireHeld = false;
  }
});

// ==================== GAMEPAD SUPPORT ====================
const gamepadPoller = new GamepadPoller();
let padFireHeld = false;

function pollGamepad(dt) {
  const gp = gamepadPoller.poll(1);
  if (gamepadBadge) {
    gamepadBadge.classList.toggle('hidden', gp.count === 0);
    if (gp.count > 0) gamepadBadge.textContent = gp.badgeText;
  }
  const pad = gp.pads[0];
  if (!pad) {
    if (padFireHeld) {
      padFireHeld = false;
      game.autoFireHeld = false;
    }
    return;
  }

  if (game.state.phase === 'title') {
    if (pad.justDir.left || pad.just('l1')) {
      audio.unlock();
      audio.playUiClick?.();
      selectedStartRound = selectedStartRound <= 1 ? ROUNDS.length : selectedStartRound - 1;
      refreshRoundPicker();
    } else if (pad.justDir.right || pad.just('r1')) {
      audio.unlock();
      audio.playUiClick?.();
      selectedStartRound = selectedStartRound >= ROUNDS.length ? 1 : selectedStartRound + 1;
      refreshRoundPicker();
    } else if (pad.just('a') || pad.just('start')) {
      game.startNewGame(selectedStartRound);
      restartArkanoidMusic();
    } else if (pad.just('y')) {
      toggleCamera();
    } else if (pad.just('x') || pad.just('l3')) {
      toggleCrt();
    } else if (pad.just('select') || pad.just('home') || pad.just('b')) {
      returnToArcade();
    }
  } else if (game.state.phase === 'paused') {
    if (pad.just('a') || pad.just('start')) game.togglePause();
    else if (pad.just('x')) { game.startNewGame(1); restartArkanoidMusic(); }
    else if (pad.just('b') || pad.just('select') || pad.just('home')) returnToArcade();
  } else if (game.state.phase === 'gameover') {
    if (pad.just('a') || pad.just('start')) { game.startNewGame(1); restartArkanoidMusic(); }
    else if (pad.just('b') || pad.just('select') || pad.just('home')) returnToArcade();
  } else {
    const move = pad.dpad.left ? -1 : pad.dpad.right ? 1 : pad.lx;
    const speedMult = (pad.down('l1') || pad.down('l2')) ? 0.50 : (pad.down('r1') || pad.down('r2')) ? 1.55 : 1.0;

    if (move !== 0 && (game.state.phase === 'playing' || game.state.phase === 'round_intro')) {
      game.movePaddleByDelta(move * 12.5 * speedMult * dt);
    }

    if (pad.just('a') || pad.just('b')) {
      audio.unlock();
      game.triggerAction();
    }
    const nextPadFire = pad.down('a') || pad.down('b');
    if (nextPadFire) {
      padFireHeld = true;
      game.autoFireHeld = true;
    } else if (padFireHeld) {
      padFireHeld = false;
      game.autoFireHeld = false;
    }

    if (pad.just('y')) toggleCamera();
    if (pad.just('x') || pad.just('l3')) toggleCrt();
    if (pad.just('select')) toggleMusic();
    if (pad.just('r3')) toggleMute();
    if (pad.just('start') || pad.just('home')) game.togglePause();
  }
}

// ==================== POINTER / MOUSE / CANVAS TOUCH CONTROLS ====================
let activeCanvasTouchId = null;
let canvasTouchStartX = 0;
let canvasTouchMoved = false;

function mapClientXToWorldX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const localX = clientX - rect.left;
  return projection.screenXToPaddleX(localX);
}

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    if (game.state.phase === 'playing' || game.state.phase === 'round_intro') {
      game.setPointerTarget(mapClientXToWorldX(e.clientX));
    }
    return;
  }

  if (e.pointerId === activeCanvasTouchId) {
    if (Math.abs(e.clientX - canvasTouchStartX) > 6) {
      canvasTouchMoved = true;
    }
    game.setPointerTarget(mapClientXToWorldX(e.clientX));
  }
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (game.state.phase === 'title') {
    game.startNewGame(selectedStartRound);
    return;
  }
  if (e.pointerType === 'mouse') {
    game.setPointerTarget(mapClientXToWorldX(e.clientX));
    game.triggerAction();
    game.autoFireHeld = true;
    return;
  }

  activeCanvasTouchId = e.pointerId;
  canvasTouchStartX = e.clientX;
  canvasTouchMoved = false;
  canvas.setPointerCapture(e.pointerId);
  game.setPointerTarget(mapClientXToWorldX(e.clientX));

  if (game.state.balls.some((b) => b.stuck) || game.state.vaus.mode === 'L') {
    game.triggerAction();
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') {
    game.autoFireHeld = false;
    return;
  }
  if (e.pointerId === activeCanvasTouchId) {
    if (!canvasTouchMoved) {
      game.triggerAction();
    }
    activeCanvasTouchId = null;
  }
});

canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerId === activeCanvasTouchId) activeCanvasTouchId = null;
  game.autoFireHeld = false;
});

// ==================== DEDICATED BOTTOM GLIDE PAD (TOUCH) ====================
let glidePointerId = null;
let glideLastX = 0;

glidePad?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  glidePointerId = e.pointerId;
  glideLastX = e.clientX;
  glidePad.setPointerCapture(e.pointerId);
});

glidePad?.addEventListener('pointermove', (e) => {
  if (e.pointerId !== glidePointerId) return;
  e.preventDefault();
  const dxPx = e.clientX - glideLastX;
  glideLastX = e.clientX;

  const padWidth = Math.max(120, glidePad.getBoundingClientRect().width);
  const worldDx = (dxPx / padWidth) * PLAYFIELD_W * 1.48;
  game.movePaddleByDelta(worldDx);
});

glidePad?.addEventListener('pointerup', (e) => {
  if (e.pointerId === glidePointerId) glidePointerId = null;
});

glidePad?.addEventListener('pointercancel', (e) => {
  if (e.pointerId === glidePointerId) glidePointerId = null;
});

elTouchActionBtn?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  game.triggerAction();
  game.autoFireHeld = true;
});

elTouchActionBtn?.addEventListener('pointerup', (e) => {
  e.preventDefault();
  game.autoFireHeld = false;
});

elTouchActionBtn?.addEventListener('pointercancel', () => {
  game.autoFireHeld = false;
});

// ==================== IDLE DEMO MODE ====================
const IS_IDLE_DEMO = new URLSearchParams(window.location.search).get('demo') === '1';
let demoElapsed = 0;
let demoLaunchTimer = 0.55;
let demoEndedSent = false;

function endArkanoidDemo() {
  if (demoEndedSent) return;
  demoEndedSent = true;
  window.parent?.postMessage({ type: 'RETURN_TO_ARCADE' }, '*');
}

if (IS_IDLE_DEMO) {
  audio.muted = true;
  document.getElementById('touch-dock')?.style.setProperty('display', 'none');
  const startRound = 1 + Math.floor(Math.random() * Math.min(6, ROUNDS.length));
  game.startNewGame(startRound);

  const demoBanner = document.createElement('div');
  demoBanner.textContent = 'DEMO · PRESS START';
  demoBanner.style.cssText =
    'position:fixed;bottom:34px;left:50%;transform:translateX(-50%);z-index:999;' +
    'font:900 16px ui-monospace,Consolas,monospace;letter-spacing:0.22em;color:#ffe229;' +
    'text-shadow:0 2px 0 #000,0 0 12px #000;pointer-events:none;animation:arcadeBlink 1s steps(2,start) infinite;';
  document.body.appendChild(demoBanner);

  const interrupt = (e) => {
    e.preventDefault();
    endArkanoidDemo();
  };
  window.addEventListener('keydown', interrupt, true);
  window.addEventListener('pointerdown', interrupt, true);
  window.addEventListener('touchstart', interrupt, true);
}

function stepArkanoidDemoAI(dt) {
  demoElapsed += dt;
  const st = game.state;

  const gp = gamepadPoller.poll(1);
  if (gp.pads[0] && gp.pads[0].anyJustPressed()) {
    endArkanoidDemo();
    return;
  }

  if (st.phase === 'gameover' || st.phase === 'dying' || demoElapsed >= 32) {
    endArkanoidDemo();
    return;
  }

  if (st.phase !== 'playing') return;

  const hasStuck = st.balls.some((b) => b.stuck);
  if (hasStuck) {
    demoLaunchTimer -= dt;
    if (demoLaunchTimer <= 0) {
      game.triggerAction();
      demoLaunchTimer = 0.55;
    }
  }

  if (st.vaus.mode === 'L' && Math.floor(demoElapsed * 5) % 2 === 0) {
    game.triggerAction();
  }

  let targetX = PLAYFIELD_W * 0.5;
  const activeBalls = st.balls.filter((b) => !b.stuck);
  if (activeBalls.length > 0) {
    activeBalls.sort((a, b) => b.y - a.y);
    const b = activeBalls[0];
    const aimOffset = Math.sin(demoElapsed * 1.9) * (st.vaus.width * 0.24);
    targetX = b.x + aimOffset;
  } else if (st.capsules.length > 0) {
    targetX = st.capsules[0].x;
  }

  const clamped = Math.max(st.vaus.width * 0.5, Math.min(PLAYFIELD_W - st.vaus.width * 0.5, targetX));
  const cur = st.vaus.x;
  const nextX = cur + (clamped - cur) * Math.min(1, dt * 11);
  game.setPointerTarget(nextX);
}

// ==================== MAIN FIXED-TIMESTEP INTERPOLATED LOOP ====================
const FIXED_DT = 1 / 120;
let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;

  if (IS_IDLE_DEMO) {
    stepArkanoidDemoAI(frameDt);
  } else {
    pollGamepad(frameDt);
  }

  let steps = 0;
  while (accumulator >= FIXED_DT && steps < 6) {
    projection.update(FIXED_DT);
    game.update(FIXED_DT);
    accumulator -= FIXED_DT;
    steps++;
  }
  if (steps === 6) accumulator = 0;

  const alpha = Math.max(0, Math.min(1, accumulator / FIXED_DT));
  syncMusicForState();
  renderer.render(game.state, alpha);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
