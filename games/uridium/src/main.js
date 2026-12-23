// URIDIUM — Unified Arcade Cabinet Entry, 120Hz Fixed Loop, Keyboard + Gamepad + Touch Controls

import { DREADNOUGHTS } from './constants.js';
import { UridiumAudio } from './audio.js';
import { UridiumRenderer } from './renderer.js';
import { UridiumGame } from './game.js';
import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';

const CABINET_CRT_KEY = 'iso_arcade_crt_v1';
const IS_EMBEDDED = window.self !== window.top;
const IS_IDLE_DEMO = new URLSearchParams(window.location.search).get('demo') === '1';

const MANTA_LIFE_SVG = `<svg class="manta-life-icon" viewBox="0 0 38 26" aria-hidden="true"><path d="M35 13 L25 9 Q20 7 23 4 L31 2 Q21 0 11 2 L3 7 L6 10 L2 11 L2 15 L6 16 L3 19 L11 24 Q21 26 31 24 L23 22 Q20 19 25 17 Z" fill="#dce8fa" stroke="#3ee8ff" stroke-width="1.3"/></svg>`;

const canvas = document.getElementById('game-canvas');
const canvasWrap = document.getElementById('canvas-wrap');

const renderer = new UridiumRenderer(canvas);
const audio = new UridiumAudio();

function readCabinetCrt() {
  try {
    const v = localStorage.getItem(CABINET_CRT_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}
let cabinetCrtOn = readCabinetCrt();
renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;

// HUD & Overlay Elements
const elScore = document.getElementById('hud-score');
const elHigh = document.getElementById('hud-high');
const elLevel = document.getElementById('hud-level');
const elLives = document.getElementById('hud-lives');
const elStatus = document.getElementById('hud-status');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovGameOver = document.getElementById('overlay-gameover');

const elGoScore = document.getElementById('go-score');
const elGoHigh = document.getElementById('go-high');
const elGoLevel = document.getElementById('go-level');
const elTitleLvl = document.getElementById('title-lvl-val');

const btnArcade = document.getElementById('btn-arcade');
const btnCrt = document.getElementById('btn-crt');
const btnStick = document.getElementById('btn-stick');
const btnMusic = document.getElementById('btn-music');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const gamepadBadge = document.getElementById('gamepad-badge');

const joyBaseEl = document.getElementById('virtual-joystick');
const joyKnobEl = document.getElementById('joystick-knob');
const fireTouchBtn = document.getElementById('btn-fire-touch');

let selectedStartLevel = 1;
let lastLivesRendered = -1;
let joystickVisible = false;

function padScore(n) {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

function padLvl(n) {
  return String(n).padStart(2, '0');
}

function returnToArcade() {
  audio.playUiClick();
  if (IS_EMBEDDED) {
    window.parent?.postMessage({ type: 'RETURN_TO_ARCADE' }, '*');
  } else {
    window.location.href = '../../index.html';
  }
}

function updateHud(hud) {
  const sStr = padScore(hud.score);
  const hStr = padScore(hud.highScore);
  const lStr = padLvl(hud.level);

  if (elScore) elScore.textContent = sStr;
  if (elHigh) elHigh.textContent = hStr;
  if (elLevel) elLevel.textContent = lStr;

  if (elLives && lastLivesRendered !== hud.lives) {
    lastLivesRendered = hud.lives;
    elLives.innerHTML = MANTA_LIFE_SVG.repeat(Math.max(0, Math.min(6, hud.lives)));
  }

  if (elStatus) {
    const showLand = hud.landReady && hud.phase === 'playing';
    elStatus.classList.toggle('hidden', !showLand);
    if (showLand) elStatus.textContent = 'LAND NOW';
  }

  ovTitle?.classList.toggle('active', hud.phase === 'title');
  ovPause?.classList.toggle('active', hud.phase === 'paused');
  ovGameOver?.classList.toggle('active', hud.phase === 'gameover');

  if (hud.phase === 'gameover') {
    if (elGoScore) elGoScore.textContent = sStr;
    if (elGoHigh) elGoHigh.textContent = hStr;
    if (elGoLevel) elGoLevel.textContent = lStr;
  }
}

const game = new UridiumGame(audio, updateHud);
window.__arcadeMusic = audio.music;
let lastMusicPhase = null;

function restartUridiumMusic() {
  if (IS_IDLE_DEMO) return;
  audio.unlock();
  audio.music.setIntensity(0);
  audio.music.play('uridium', { restart: true });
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
    } else if (ph === 'stage_clear') {
      audio.music.playStinger('clear', 'uridium');
    } else if (ph === 'gameover') {
      audio.music.playStinger('gameover', 'uridium');
    } else if (ph === 'intro' || ph === 'playing') {
      if (prev === 'title' || prev === 'gameover' || prev === 'stage_clear' || prev === null) {
        audio.music.setIntensity(0);
        audio.music.play('uridium', { restart: true });
      }
    }
  }
  if (ph === 'playing' || ph === 'escape' || ph === 'landing') {
    audio.music.setIntensity(ph === 'escape' || st.landReady ? 1 : 0);
  }
}

function refreshLevelPicker() {
  const d = DREADNOUGHTS[(selectedStartLevel - 1) % DREADNOUGHTS.length];
  if (elTitleLvl) elTitleLvl.textContent = `${padLvl(selectedStartLevel)} · ${d.name}`;
}
refreshLevelPicker();

document.getElementById('btn-lvl-prev')?.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  selectedStartLevel = selectedStartLevel <= 1 ? DREADNOUGHTS.length : selectedStartLevel - 1;
  refreshLevelPicker();
});

document.getElementById('btn-lvl-next')?.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  selectedStartLevel = selectedStartLevel >= DREADNOUGHTS.length ? 1 : selectedStartLevel + 1;
  refreshLevelPicker();
});

document.getElementById('btn-start')?.addEventListener('click', () => {
  game.startNewGame(selectedStartLevel);
  restartUridiumMusic();
});
document.getElementById('btn-resume')?.addEventListener('click', () => game.togglePause());
document.getElementById('btn-restart-pause')?.addEventListener('click', () => {
  game.startNewGame(1);
  restartUridiumMusic();
});
document.getElementById('btn-play-again')?.addEventListener('click', () => {
  game.startNewGame(1);
  restartUridiumMusic();
});

btnArcade?.addEventListener('click', returnToArcade);
document.getElementById('btn-pause-menu')?.addEventListener('click', returnToArcade);
document.getElementById('btn-go-menu')?.addEventListener('click', returnToArcade);

function syncToggleLabels() {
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
  btnStick?.classList.toggle('active', joystickVisible);
}
syncToggleLabels();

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
  audio.playUiClick();
  cabinetCrtOn = !cabinetCrtOn;
  try {
    localStorage.setItem(CABINET_CRT_KEY, cabinetCrtOn ? '1' : '0');
  } catch { /* ignore */ }
  renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;
  if (IS_EMBEDDED) window.parent?.postMessage({ type: 'CABINET_CRT_TOGGLE' }, '*');
  syncToggleLabels();
}

function toggleVirtualJoystick(force = null) {
  joystickVisible = force !== null ? force : !joystickVisible;
  joyBaseEl?.classList.toggle('hidden', !joystickVisible);
  fireTouchBtn?.classList.toggle('hidden', !joystickVisible);
  syncToggleLabels();
}

if (('ontouchstart' in window || navigator.maxTouchPoints > 0) && !IS_IDLE_DEMO) {
  toggleVirtualJoystick(true);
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

btnMusic?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMusic(); });
btnMute?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });
btnCrt?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleCrt(); });
btnStick?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleVirtualJoystick(); });
btnPause?.addEventListener('click', (e) => { e.currentTarget.blur(); game.togglePause(); });

// ==================== RESPONSIVE VIEWPORT ====================
function handleResize() {
  const rect = canvasWrap.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    const viewW = renderer.resize(rect.width, rect.height);
    game.setViewportWidth(viewW);
  }
}
new ResizeObserver(handleResize).observe(canvasWrap);
window.addEventListener('resize', handleResize);
handleResize();

// ==================== KEYBOARD CONTROLS ====================
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter'].includes(e.code)) {
    e.preventDefault();
  }

  if (game.state.phase === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      audio.unlock();
      audio.playUiClick();
      selectedStartLevel = selectedStartLevel <= 1 ? DREADNOUGHTS.length : selectedStartLevel - 1;
      refreshLevelPicker();
      return;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      audio.unlock();
      audio.playUiClick();
      selectedStartLevel = selectedStartLevel >= DREADNOUGHTS.length ? 1 : selectedStartLevel + 1;
      refreshLevelPicker();
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!e.repeat) { game.startNewGame(selectedStartLevel); restartUridiumMusic(); }
      return;
    }
    if (e.code === 'Escape') { returnToArcade(); return; }
  }

  if (game.state.phase === 'gameover') {
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      game.startNewGame(1);
      restartUridiumMusic();
      return;
    }
  }

  audio.unlock();
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.keys.right = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') game.keys.up = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') game.keys.down = true;
  if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyX') game.keys.fire = true;

  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) game.togglePause();
  if (e.code === 'KeyM' && !e.repeat) toggleMusic();
  if (e.code === 'KeyN' && !e.repeat) toggleMute();
  if (e.code === 'KeyG' && !e.repeat) toggleCrt();
  if (e.code === 'KeyJ' && !e.repeat) toggleVirtualJoystick();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.keys.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') game.keys.up = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') game.keys.down = false;
  if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyX') game.keys.fire = false;
});

window.addEventListener('blur', () => {
  game.keys.left = false;
  game.keys.right = false;
  game.keys.up = false;
  game.keys.down = false;
  game.keys.fire = false;
});

canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (game.state.phase === 'title') {
    game.startNewGame(selectedStartLevel);
    restartUridiumMusic();
  }
});

// ==================== VIRTUAL TOUCH JOYSTICK & FIRE ====================
let joyActive = false;
let joyTouchId = null;

function handleStick(clientX, clientY) {
  if (!joyBaseEl || !joyKnobEl) return;
  const rect = joyBaseEl.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = rect.width * 0.34;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, maxR);
  const angle = Math.atan2(dy, dx);
  joyKnobEl.style.transform = `translate(calc(-50% + ${Math.cos(angle) * clamped}px), calc(-50% + ${Math.sin(angle) * clamped}px))`;
  game.joy.x = clamped > 10 ? (Math.cos(angle) * clamped) / maxR : 0;
  game.joy.y = clamped > 10 ? (Math.sin(angle) * clamped) / maxR : 0;
}

function resetStick() {
  joyActive = false;
  joyTouchId = null;
  game.joy.x = 0;
  game.joy.y = 0;
  if (joyKnobEl) joyKnobEl.style.transform = 'translate(-50%, -50%)';
}

joyBaseEl?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio.unlock();
  joyActive = true;
  joyTouchId = e.pointerId;
  joyBaseEl.setPointerCapture(e.pointerId);
  handleStick(e.clientX, e.clientY);
});
joyBaseEl?.addEventListener('pointermove', (e) => {
  if (!joyActive || e.pointerId !== joyTouchId) return;
  e.preventDefault();
  handleStick(e.clientX, e.clientY);
});
joyBaseEl?.addEventListener('pointerup', (e) => { if (e.pointerId === joyTouchId) resetStick(); });
joyBaseEl?.addEventListener('pointercancel', resetStick);

fireTouchBtn?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio.unlock();
  game.keys.fire = true;
});
fireTouchBtn?.addEventListener('pointerup', () => { game.keys.fire = false; });
fireTouchBtn?.addEventListener('pointercancel', () => { game.keys.fire = false; });

// ==================== GAMEPAD SUPPORT ====================
const gamepadPoller = new GamepadPoller();
let padFireHeld = false;
let padActiveJoy = false;
let padFlipTimer = 0;
let padFlipDir = 0;

function pollGamepad(dt) {
  if (padFlipTimer > 0) padFlipTimer = Math.max(0, padFlipTimer - dt);

  const gp = gamepadPoller.poll(1);
  if (gamepadBadge) {
    gamepadBadge.classList.toggle('hidden', gp.count === 0);
    if (gp.count > 0) gamepadBadge.textContent = gp.badgeText;
  }
  const pad = gp.pads[0];
  if (!pad) {
    if (padActiveJoy && !joyActive) {
      game.joy.x = 0;
      game.joy.y = 0;
      padActiveJoy = false;
    }
    if (padFireHeld) {
      padFireHeld = false;
      game.keys.fire = false;
    }
    return;
  }

  if (game.state.phase === 'title') {
    if (pad.justDir.left || pad.just('l1')) {
      selectedStartLevel = selectedStartLevel <= 1 ? DREADNOUGHTS.length : selectedStartLevel - 1;
      refreshLevelPicker();
    } else if (pad.justDir.right || pad.just('r1')) {
      selectedStartLevel = selectedStartLevel >= DREADNOUGHTS.length ? 1 : selectedStartLevel + 1;
      refreshLevelPicker();
    } else if (pad.just('a') || pad.just('start')) {
      game.startNewGame(selectedStartLevel);
      restartUridiumMusic();
    } else if (pad.just('select') || pad.just('home') || pad.just('b')) {
      returnToArcade();
    }
  } else if (game.state.phase === 'paused') {
    if (pad.just('a') || pad.just('start')) game.togglePause();
    else if (pad.just('x')) { game.startNewGame(1); restartUridiumMusic(); }
    else if (pad.just('b') || pad.just('select') || pad.just('home')) returnToArcade();
  } else if (game.state.phase === 'gameover') {
    if (pad.just('a') || pad.just('start')) { game.startNewGame(1); restartUridiumMusic(); }
    else if (pad.just('b') || pad.just('select') || pad.just('home')) returnToArcade();
  } else {
    // Quick 180° Reverse Flip (barrel-roll turnaround!)
    if (pad.just('b') || pad.just('l1')) {
      padFlipDir = -(game.state.ship.facing || 1);
      padFlipTimer = 0.20;
    }

    if (!joyActive) {
      let jx = pad.move.x;
      const jy = pad.move.y;

      if (padFlipTimer > 0 && jx === 0) {
        jx = padFlipDir;
      } else if (jx === 0 && (pad.down('r1') || pad.down('r2'))) {
        jx = game.state.ship.facing || 1; // Afterburner thrust!
      } else if (jx === 0 && (pad.down('l2') || pad.down('y'))) {
        const vx = game.state.ship.vx || 0;
        if (Math.abs(vx) > 25) {
          jx = -Math.sign(vx) * 0.65; // Air brake / hover for runway landings!
        }
      }

      if (jx !== 0 || jy !== 0) {
        game.joy.x = jx;
        game.joy.y = jy;
        padActiveJoy = true;
      } else if (padActiveJoy) {
        game.joy.x = 0;
        game.joy.y = 0;
        padActiveJoy = false;
      }
    }

    const nextPadFire = pad.down('a') || pad.down('x');
    if (nextPadFire) {
      padFireHeld = true;
      game.keys.fire = true;
    } else if (padFireHeld) {
      padFireHeld = false;
      game.keys.fire = false;
    }

    if (pad.just('l3')) toggleCrt();
    if (pad.just('select')) toggleMusic();
    if (pad.just('r3')) toggleMute();
    if (pad.just('start') || pad.just('home')) game.togglePause();
  }
}

// ==================== CABINET IDLE DEMO MODE ====================
let demoElapsed = 0;
let demoEnded = false;
function endDemo() {
  if (demoEnded) return;
  demoEnded = true;
  window.parent?.postMessage({ type: 'RETURN_TO_ARCADE' }, '*');
}

if (IS_IDLE_DEMO) {
  audio.muted = true;
  ovTitle?.classList.remove('active');
  const demoBanner = document.createElement('div');
  demoBanner.textContent = 'DEMO · PRESS START';
  demoBanner.style.cssText =
    'position:fixed;bottom:34px;left:50%;transform:translateX(-50%);z-index:999;' +
    'font:900 16px ui-monospace,Consolas,monospace;letter-spacing:0.22em;color:#ffe229;' +
    'text-shadow:0 2px 0 #000,0 0 12px #000;pointer-events:none;animation:arcadeBlink 1s steps(2,start) infinite;';
  document.body.appendChild(demoBanner);

  const interrupt = (e) => { e.preventDefault(); endDemo(); };
  window.addEventListener('keydown', interrupt, true);
  window.addEventListener('pointerdown', interrupt, true);
  window.addEventListener('touchstart', interrupt, true);
}

// ==================== MAIN 120HZ FIXED-TIMESTEP LOOP ====================
const FIXED_DT = 1 / 120;
let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;

  if (IS_IDLE_DEMO) {
    demoElapsed += frameDt;
    const gp = gamepadPoller.poll(1);
    if (gp.pads[0] && gp.pads[0].anyJustPressed()) endDemo();
    if (demoElapsed >= 32) endDemo();
  } else {
    pollGamepad(frameDt);
  }

  let steps = 0;
  while (accumulator >= FIXED_DT && steps < 6) {
    game.update(FIXED_DT);
    accumulator -= FIXED_DT;
    steps++;
  }
  if (steps === 6) accumulator = 0;

  syncMusicForState();
  renderer.render(game.state);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
