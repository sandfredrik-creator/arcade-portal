// MISSILE COMMAND — Unified Arcade Cabinet Entry, 120Hz Loop, Mouse/Touch/KB/Gamepad Controls

import { MissileAudio } from './audio.js';
import { MissileRenderer } from './renderer.js';
import { MissileCommandGame } from './game.js';
import { GamepadPoller } from '../../../shared/input/gamepadAdapter.js';
import { mountBuildStamp } from '../../../shared/buildInfo.js';

const CABINET_CRT_KEY = 'iso_arcade_crt_v1';
const IS_EMBEDDED = window.self !== window.top;
const IS_IDLE_DEMO = new URLSearchParams(window.location.search).get('demo') === '1';

const CITY_PIP_SVG = `<svg class="city-pip" viewBox="0 0 22 14" aria-hidden="true"><rect x="1" y="7" width="4" height="6" fill="#2eff8a"/><rect x="6" y="3" width="5" height="10" fill="#3ee8ff"/><rect x="12" y="1" width="5" height="12" fill="#2eff8a"/><rect x="18" y="6" width="3" height="7" fill="#3ee8ff"/></svg>`;

const canvas = document.getElementById('game-canvas');
const canvasWrap = document.getElementById('canvas-wrap');

const renderer = new MissileRenderer(canvas);
const audio = new MissileAudio();

function readCabinetCrt() {
  try {
    return localStorage.getItem(CABINET_CRT_KEY) === '1';
  } catch {
    return false;
  }
}
let cabinetCrtOn = readCabinetCrt();
renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;
mountBuildStamp();

// HUD & Overlay Elements
const elScore = document.getElementById('hud-score');
const elHigh = document.getElementById('hud-high');
const elWave = document.getElementById('hud-wave');
const elCities = document.getElementById('hud-cities');
const elMult = document.getElementById('hud-mult');
const elAlert = document.getElementById('hud-alert');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovGameOver = document.getElementById('overlay-gameover');

const elGoScore = document.getElementById('go-score');
const elGoHigh = document.getElementById('go-high');
const elGoWave = document.getElementById('go-wave');

const btnArcade = document.getElementById('btn-arcade');
const btnCrt = document.getElementById('btn-crt');
const btnMusic = document.getElementById('btn-music');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const gamepadBadge = document.getElementById('gamepad-badge');

function padScore(n) { return String(Math.max(0, Math.floor(n))).padStart(6, '0'); }
function padNum(n) { return String(Math.max(0, Math.floor(n))).padStart(2, '0'); }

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
  const wStr = padNum(hud.wave);

  if (elScore) elScore.textContent = sStr;
  if (elHigh) elHigh.textContent = hStr;
  if (elWave) elWave.textContent = wStr;
  if (elMult) elMult.textContent = `×${hud.multiplier}`;
  if (elAlert) elAlert.classList.toggle('hidden', !hud.smartAlert);

  if (elCities && Array.isArray(hud.citiesAlive)) {
    elCities.innerHTML = hud.citiesAlive
      .map((alive) => (alive ? CITY_PIP_SVG : CITY_PIP_SVG.replace('class="city-pip"', 'class="city-pip dead"')))
      .join('');
  }

  document.body.classList.toggle('playing-cursor', hud.phase === 'playing');
  ovTitle?.classList.toggle('active', hud.phase === 'title');
  ovPause?.classList.toggle('active', hud.phase === 'paused');
  ovGameOver?.classList.toggle('active', hud.phase === 'gameover');

  if (hud.phase === 'gameover') {
    if (elGoScore) elGoScore.textContent = sStr;
    if (elGoHigh) elGoHigh.textContent = hStr;
    if (elGoWave) elGoWave.textContent = wStr;
  }
}

const game = new MissileCommandGame(audio, updateHud);
window.__arcadeMusic = audio.music;
let lastMusicPhase = null;

function restartMissileMusic() {
  if (IS_IDLE_DEMO) return;
  audio.unlock();
  audio.music.setIntensity(0);
  audio.music.play('missile', { restart: true });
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
    } else if (ph === 'wave_tally') {
      audio.music.playStinger('clear', 'missile');
    } else if (ph === 'ending' || ph === 'gameover') {
      audio.music.playStinger('gameover', 'missile');
    } else if (ph === 'wave_intro' || ph === 'playing') {
      if (prev === 'title' || prev === 'gameover' || prev === 'wave_tally' || prev === null) {
        audio.music.setIntensity(0);
        audio.music.play('missile', { restart: true });
      }
    }
  }
  if (ph === 'playing') {
    audio.music.setIntensity(st.activeSmartAlert || st.wave >= 5 ? 1 : 0);
  }
}

// Start / Pause / Restart / Menu buttons
document.getElementById('btn-start')?.addEventListener('click', () => {
  game.startNewGame();
  restartMissileMusic();
});
document.getElementById('btn-resume')?.addEventListener('click', () => game.togglePause());
document.getElementById('btn-restart-pause')?.addEventListener('click', () => {
  game.startNewGame();
  restartMissileMusic();
});
document.getElementById('btn-play-again')?.addEventListener('click', () => {
  game.startNewGame();
  restartMissileMusic();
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
}
syncToggleLabels();

function toggleMusic() {
  audio.unlock();
  audio.toggleMusic();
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
  try { localStorage.setItem(CABINET_CRT_KEY, cabinetCrtOn ? '1' : '0'); } catch { /* ignore */ }
  renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;
  if (IS_EMBEDDED) window.parent?.postMessage({ type: 'CABINET_CRT_TOGGLE' }, '*');
  syncToggleLabels();
}

// Keep Missile Command's BGM OFF default isolated from the Portal's global CABINET_MUSIC broadcast!
window.addEventListener('message', (e) => {
  if (!e.data) return;
  if (e.data.type === 'CABINET_CRT') {
    cabinetCrtOn = Boolean(e.data.enabled);
    renderer.crtEnabled = !IS_EMBEDDED && cabinetCrtOn;
    syncToggleLabels();
  }
});

btnMusic?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMusic(); });
btnMute?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });
btnCrt?.addEventListener('click', (e) => { e.currentTarget.blur(); toggleCrt(); });
btnPause?.addEventListener('click', (e) => { e.currentTarget.blur(); game.togglePause(); });

// ==================== RESIZING ====================
function handleResize() {
  const rect = canvasWrap.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) renderer.resize(rect.width, rect.height);
}
new ResizeObserver(handleResize).observe(canvasWrap);
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
handleResize();

// ==================== MOUSE / TOUCH AIM & FIRE ====================
canvas.addEventListener('pointermove', (e) => {
  if (game.state.phase !== 'playing' && game.state.phase !== 'wave_intro') return;
  const pt = renderer.screenToWorld(e.clientX, e.clientY);
  game.setReticle(pt.x, pt.y);
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (game.state.phase === 'title') {
    game.startNewGame();
    restartMissileMusic();
    return;
  }
  if (game.state.phase !== 'playing') return;
  e.preventDefault();
  const pt = renderer.screenToWorld(e.clientX, e.clientY);
  // Left-click / touch fires nearest battery; middle=Center, right=Right battery
  const pref = e.button === 2 ? 2 : e.button === 1 ? 1 : null;
  game.fireAt(pt.x, pt.y, pref);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ==================== KEYBOARD CONTROLS ====================
const keys = { left: false, right: false, up: false, down: false };

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter'].includes(e.code)) {
    e.preventDefault();
  }

  if (game.state.phase === 'title') {
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      game.startNewGame();
      restartMissileMusic();
      return;
    }
    if (e.code === 'Escape') { returnToArcade(); return; }
  }

  if (game.state.phase === 'gameover') {
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      game.startNewGame();
      restartMissileMusic();
      return;
    }
  }

  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;

  if (!e.repeat && game.state.phase === 'playing') {
    const r = game.state.reticle;
    if (e.code === 'Space' || e.code === 'Enter') {
      audio.unlock();
      game.fireAt(r.x, r.y, null);
    } else if (e.code === 'Digit1' || e.code === 'KeyZ') {
      audio.unlock();
      game.fireAt(r.x, r.y, 0);
    } else if (e.code === 'Digit2' || e.code === 'KeyX') {
      audio.unlock();
      game.fireAt(r.x, r.y, 1);
    } else if (e.code === 'Digit3' || e.code === 'KeyC') {
      audio.unlock();
      game.fireAt(r.x, r.y, 2);
    }
  }

  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) game.togglePause();
  if (e.code === 'KeyM' && !e.repeat) toggleMusic();
  if (e.code === 'KeyN' && !e.repeat) toggleMute();
  if (e.code === 'KeyG' && !e.repeat) toggleCrt();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
});

window.addEventListener('blur', () => {
  keys.left = keys.right = keys.up = keys.down = false;
});

// ==================== GAMEPAD SUPPORT (8BitDo & Retro Pads) ====================
const gamepadPoller = new GamepadPoller();

function pollGamepad(dt) {
  const gp = gamepadPoller.poll(1);
  if (gamepadBadge) {
    gamepadBadge.classList.toggle('hidden', gp.count === 0);
    if (gp.count > 0) gamepadBadge.textContent = gp.badgeText;
  }
  const pad = gp.pads[0];
  if (!pad) return;

  if (game.state.phase === 'title') {
    if (pad.just('a') || pad.just('start')) { game.startNewGame(); restartMissileMusic(); }
    else if (pad.just('select') || pad.just('home') || pad.just('b')) returnToArcade();
  } else if (game.state.phase === 'paused') {
    if (pad.just('a') || pad.just('start')) game.togglePause();
    else if (pad.just('x')) { game.startNewGame(); restartMissileMusic(); }
    else if (pad.just('b') || pad.just('select') || pad.just('home')) returnToArcade();
  } else if (game.state.phase === 'gameover') {
    if (pad.just('a') || pad.just('start')) { game.startNewGame(); restartMissileMusic(); }
    else if (pad.just('b') || pad.just('select') || pad.just('home')) returnToArcade();
  } else {
    const precision = pad.down('l2') ? 0.5 : 1.0;
    const speed = 560 * precision;
    if (pad.move.x !== 0 || pad.move.y !== 0) {
      game.moveReticle(pad.move.x * speed * dt, pad.move.y * speed * dt);
    }
    const r = game.state.reticle;
    if (pad.just('a') || pad.just('b')) { audio.unlock(); game.fireAt(r.x, r.y, null); }
    if (pad.just('l1')) { audio.unlock(); game.fireAt(r.x, r.y, 0); }
    if (pad.just('x')) { audio.unlock(); game.fireAt(r.x, r.y, 1); }
    if (pad.just('r1')) { audio.unlock(); game.fireAt(r.x, r.y, 2); }
    if (pad.just('y')) toggleCrt();
    if (pad.just('select')) toggleMusic();
    if (pad.just('r3')) toggleMute();
    if (pad.just('start') || pad.just('home')) game.togglePause();
  }
}

// ==================== MAIN 120Hz LOOP ====================
let lastTs = performance.now();
let acc = 0;
const STEP = 1 / 120;

audio.preload();

function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;

  pollGamepad(dt);

  // Smooth keyboard reticle slewing
  const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  if ((kx !== 0 || ky !== 0) && (game.state.phase === 'playing' || game.state.phase === 'wave_intro')) {
    const mag = Math.hypot(kx, ky);
    game.moveReticle((kx / mag) * 580 * dt, (ky / mag) * 580 * dt);
  }

  acc += dt;
  while (acc >= STEP) {
    game.update(STEP);
    acc -= STEP;
  }

  syncMusicForState();
  renderer.render(game.state);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
