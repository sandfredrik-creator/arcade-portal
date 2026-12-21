// Isometric Arkanoid — Main Entry, Loop, Responsive Viewport, & Multi-Device Controls
// Seamless on Desktop PC (Mouse + Keyboard), iPad (Touch / Pencil / Landscape & Portrait), and Phones.

import { PLAYFIELD_W } from './constants.js';
import { ROUNDS } from './levels.js';
import { IsoProjection } from './projection.js';
import { ArcadeAudio } from './audio.js';
import { IsoRenderer } from './renderer.js';
import { ArkanoidGame } from './game.js';

const canvas = document.getElementById('game-canvas');
const canvasWrap = document.getElementById('canvas-wrap');

const projection = new IsoProjection();
const renderer = new IsoRenderer(canvas, projection);
const audio = new ArcadeAudio();
audio.preload();

// HUD elements
const elDScore = document.getElementById('d-score');
const elDHigh = document.getElementById('d-high');
const elDRound = document.getElementById('d-round');
const elDRoundName = document.getElementById('d-round-name');
const elDLives = document.getElementById('d-lives');
const elDMode = document.getElementById('d-mode-badge');

const elMScore = document.getElementById('m-score');
const elMHigh = document.getElementById('m-high');
const elMRound = document.getElementById('m-round');
const elMLives = document.getElementById('m-lives');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovGameOver = document.getElementById('overlay-gameover');

const elGoScore = document.getElementById('go-score');
const elGoHigh = document.getElementById('go-high');
const elGoRound = document.getElementById('go-round');

const elTitleRound = document.getElementById('title-round-val');
const elTouchActionBtn = document.getElementById('btn-touch-action');
const elTouchActionLabel = document.getElementById('touch-action-label');

const btnDCam = document.getElementById('d-btn-cam');
const btnDMute = document.getElementById('d-btn-mute');
const btnDCrt = document.getElementById('d-btn-crt');
const btnDPause = document.getElementById('d-btn-pause');

const btnMCam = document.getElementById('m-btn-cam');
const btnMMute = document.getElementById('m-btn-mute');
const btnMPause = document.getElementById('m-btn-pause');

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
  N: 'STANDARD',
  E: 'EXPAND (1.5×)',
  L: 'LASER CANNONS',
  C: 'MAGNETIC CATCH',
};

function updateHud(hud) {
  const sStr = padScore(hud.score);
  const hStr = padScore(hud.highScore);
  const rStr = padRound(hud.round);

  elDScore.textContent = sStr;
  elDHigh.textContent = hStr;
  elDRound.textContent = rStr;
  elDRoundName.textContent = hud.roundName;
  renderLivesPips(elDLives, hud.lives);

  elMScore.textContent = sStr;
  elMHigh.textContent = hStr;
  elMRound.textContent = rStr;
  renderLivesPips(elMLives, hud.lives);

  elDMode.textContent = hud.breakGateOpen
    ? 'BREAK WARP OPEN!'
    : hud.ballCount > 1
    ? `DISRUPTION ×${hud.ballCount}`
    : MODE_LABELS[hud.vausMode] || 'STANDARD';
  elDMode.className = `mode-badge mode-${hud.vausMode || 'N'}`;

  // Update mobile touch action button contextually
  if (hud.vausMode === 'L' && !hud.hasStuckBall) {
    elTouchActionLabel.textContent = 'FIRE!';
    elTouchActionBtn.classList.add('laser-active');
  } else {
    elTouchActionLabel.textContent = hud.hasStuckBall ? 'LAUNCH' : 'ACTION';
    elTouchActionBtn.classList.remove('laser-active');
  }

  // Overlays
  ovTitle.classList.toggle('active', hud.phase === 'title');
  ovPause.classList.toggle('active', hud.phase === 'paused');
  ovGameOver.classList.toggle('active', hud.phase === 'gameover');

  if (hud.phase === 'gameover') {
    elGoScore.textContent = sStr;
    elGoHigh.textContent = hStr;
    elGoRound.textContent = rStr;
  }
}

const game = new ArkanoidGame(audio, updateHud);

// Round selector on title screen
function refreshRoundPicker() {
  const r = ROUNDS[(selectedStartRound - 1) % ROUNDS.length];
  elTitleRound.textContent = `${padRound(selectedStartRound)} • ${r.name}`;
}
refreshRoundPicker();

document.getElementById('btn-round-prev').addEventListener('click', () => {
  selectedStartRound = selectedStartRound <= 1 ? ROUNDS.length : selectedStartRound - 1;
  refreshRoundPicker();
});

document.getElementById('btn-round-next').addEventListener('click', () => {
  selectedStartRound = selectedStartRound >= ROUNDS.length ? 1 : selectedStartRound + 1;
  refreshRoundPicker();
});

// Start / Resume / Restart buttons
document.getElementById('btn-start').addEventListener('click', () => {
  game.startNewGame(selectedStartRound);
});

document.getElementById('btn-resume').addEventListener('click', () => {
  game.togglePause();
});

document.getElementById('btn-restart-pause').addEventListener('click', () => {
  game.startNewGame(1);
});

document.getElementById('btn-play-again').addEventListener('click', () => {
  game.startNewGame(1);
});

// Camera, Sound, CRT, Pause toggles
function syncToggleLabels() {
  const camLabel = projection.mode === 'iso' ? 'ISO' : 'TILT';
  btnDCam.textContent = `VIEW: ${camLabel}`;
  btnMCam.textContent = camLabel;

  btnDMute.textContent = audio.muted ? 'SFX: OFF' : 'SFX: ON';
  btnMMute.textContent = audio.muted ? 'MUTE' : 'SFX';

  btnDCrt.textContent = renderer.crtEnabled ? 'CRT: ON' : 'CRT: OFF';
}
syncToggleLabels();

function toggleCamera() {
  projection.toggleMode();
  syncToggleLabels();
}

function toggleMute() {
  audio.unlock();
  audio.toggleMute();
  syncToggleLabels();
}

function toggleCrt() {
  renderer.crtEnabled = !renderer.crtEnabled;
  syncToggleLabels();
}

btnDCam.addEventListener('click', toggleCamera);
btnMCam.addEventListener('click', toggleCamera);
btnDMute.addEventListener('click', toggleMute);
btnMMute.addEventListener('click', toggleMute);
btnDCrt.addEventListener('click', toggleCrt);
btnDPause.addEventListener('click', () => game.togglePause());
btnMPause.addEventListener('click', () => game.togglePause());

// ==================== RESPONSIVE RESIZING ====================
function handleResize() {
  const rect = canvasWrap.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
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
  if (['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp'].includes(e.code)) {
    e.preventDefault();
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
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
  if (e.code === 'KeyV' && !e.repeat) toggleCamera();
  if (e.code === 'KeyC' && !e.repeat) toggleCrt();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.keys.right = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    game.autoFireHeld = false;
  }
});

// ==================== POINTER / MOUSE / CANVAS TOUCH CONTROLS ====================
let activeCanvasTouchId = null;
let canvasTouchStartX = 0;
let canvasTouchMoved = false;

function mapClientXToWorldX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const localX = clientX - rect.left;
  return projection.screenXToPaddleX(localX);
}

// Mouse hover tracking on PC for silky 1:1 spinner feel
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    if (game.state.phase === 'playing' || game.state.phase === 'round_intro') {
      game.setPointerTarget(mapClientXToWorldX(e.clientX));
    }
    return;
  }

  // Touch / Pen drag directly on canvas
  if (e.pointerId === activeCanvasTouchId) {
    if (Math.abs(e.clientX - canvasTouchStartX) > 6) {
      canvasTouchMoved = true;
    }
    game.setPointerTarget(mapClientXToWorldX(e.clientX));
  }
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.pointerType === 'mouse') {
    game.setPointerTarget(mapClientXToWorldX(e.clientX));
    game.triggerAction();
    game.autoFireHeld = true;
    return;
  }

  // Touch / Apple Pencil
  activeCanvasTouchId = e.pointerId;
  canvasTouchStartX = e.clientX;
  canvasTouchMoved = false;
  canvas.setPointerCapture(e.pointerId);
  game.setPointerTarget(mapClientXToWorldX(e.clientX));

  // If ball is stuck or in Laser mode, tapping immediately launches/fires too!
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

// ==================== DEDICATED BOTTOM GLIDE PAD (PHONE / IPAD) ====================
// Relative high-precision steering so your thumb NEVER blocks the Vaus or ball!
let glidePointerId = null;
let glideLastX = 0;

glidePad.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  glidePointerId = e.pointerId;
  glideLastX = e.clientX;
  glidePad.setPointerCapture(e.pointerId);
});

glidePad.addEventListener('pointermove', (e) => {
  if (e.pointerId !== glidePointerId) return;
  e.preventDefault();
  const dxPx = e.clientX - glideLastX;
  glideLastX = e.clientX;

  const padWidth = Math.max(120, glidePad.getBoundingClientRect().width);
  // Slightly boosted sensitivity (1.48x) so full arena width is effortless in one thumb sweep
  const worldDx = (dxPx / padWidth) * PLAYFIELD_W * 1.48;
  game.movePaddleByDelta(worldDx);
});

glidePad.addEventListener('pointerup', (e) => {
  if (e.pointerId === glidePointerId) glidePointerId = null;
});

glidePad.addEventListener('pointercancel', (e) => {
  if (e.pointerId === glidePointerId) glidePointerId = null;
});

// Touch Action / Fire Button (supports press-and-hold rapid Laser fire!)
elTouchActionBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  game.triggerAction();
  game.autoFireHeld = true;
});

elTouchActionBtn.addEventListener('pointerup', (e) => {
  e.preventDefault();
  game.autoFireHeld = false;
});

elTouchActionBtn.addEventListener('pointercancel', () => {
  game.autoFireHeld = false;
});

// ==================== MAIN FIXED-TIMESTEP INTERPOLATED LOOP ====================
// 120 Hz fixed physics step + sub-frame render interpolation eliminates all frame jitter
// across 60 Hz, 120 Hz ProMotion iPads, and 144 Hz+ desktop monitors!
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

  // Subtle classic blinking DEMO banner
  const demoBanner = document.createElement('div');
  demoBanner.textContent = 'DEMO — PRESS ANY KEY OR TAP FOR MENU';
  demoBanner.style.cssText =
    'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:999;' +
    'font:900 14px ui-monospace,Consolas,monospace;letter-spacing:0.16em;color:#ffe229;' +
    'text-shadow:0 2px 0 #000,0 0 10px #000;pointer-events:none;';
  document.body.appendChild(demoBanner);

  // Interrupt demo immediately on any player key, click, or touch!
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

  // Check gamepad interrupt
  if (navigator.getGamepads) {
    const pad = Array.from(navigator.getGamepads()).find((p) => p && p.connected);
    if (pad && pad.buttons.some((b) => b && (b.pressed || b.value > 0.5))) {
      endArkanoidDemo();
      return;
    }
  }

  // Return to Arcade Menu if demo loses a life, ends, or reaches 32s reel cap
  if (st.phase === 'gameover' || st.phase === 'dying' || demoElapsed >= 32) {
    endArkanoidDemo();
    return;
  }

  if (st.phase !== 'playing') return;

  // Auto-launch stuck ball after a short beat
  const hasStuck = st.balls.some((b) => b.stuck);
  if (hasStuck) {
    demoLaunchTimer -= dt;
    if (demoLaunchTimer <= 0) {
      game.triggerAction();
      demoLaunchTimer = 0.55;
    }
  }

  // Auto-fire lasers periodically when in Laser mode
  if (st.vaus.mode === 'L' && Math.floor(demoElapsed * 5) % 2 === 0) {
    game.triggerAction();
  }

  // Track lowest active descending ball (or nearest capsule if safe!)
  let targetX = PLAYFIELD_W * 0.5;
  const activeBalls = st.balls.filter((b) => !b.stuck);
  if (activeBalls.length > 0) {
    activeBalls.sort((a, b) => b.y - a.y);
    const b = activeBalls[0];
    // Slight sinusoidal aim offset so bounces angle dynamically into bricks!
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

const FIXED_DT = 1 / 120;
let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;

  if (IS_IDLE_DEMO) {
    stepArkanoidDemoAI(frameDt);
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
  renderer.render(game.state, alpha);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
