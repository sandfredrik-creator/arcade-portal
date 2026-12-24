// MARBLE MADNESS — Entry Point & Cabinet Portal Wiring

import {
  initCabinetBridge,
  notifyMusicSync,
  notifyMuteSync,
  returnToArcade,
} from '../../../shared/bridge/cabinetBridge.js';
import { MarbleAudio } from './audio.js';
import { MarbleGame } from './game.js';
import { MarbleInput } from './input.js';
import { MarbleRenderer } from './renderer.js';

const params = new URLSearchParams(window.location.search);
const initialMode = params.get('mode') === 'ai' ? 'ai' : '1p';
const isPortalDemo = params.get('demo') === '1';

const canvas = document.getElementById('game-canvas');
const trackballPad = document.getElementById('trackball-pad');
const trackballSphere = document.getElementById('trackball-sphere');

const elScore = document.getElementById('hud-score');
const elHigh = document.getElementById('hud-high');
const elTime = document.getElementById('hud-time');
const elRace = document.getElementById('hud-race');
const elModeTag = document.getElementById('hud-mode');
const elCallout = document.getElementById('hud-callout');
const elPadBadge = document.getElementById('gamepad-badge');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovClear = document.getElementById('overlay-clear');
const ovGameOver = document.getElementById('overlay-gameover');
const ovVictory = document.getElementById('overlay-victory');
const bannerEl = document.getElementById('course-banner');

const btnArcade = document.getElementById('btn-arcade');
const btnCam = document.getElementById('btn-cam');
const btnLock = document.getElementById('btn-lock');
const btnMusic = document.getElementById('btn-music');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');

const audio = new MarbleAudio();
const renderer = new MarbleRenderer(canvas);
const input = new MarbleInput(canvas, trackballPad, trackballSphere);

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
  syncMode(mode) {
    if (elModeTag) {
      elModeTag.textContent = mode === 'ai' ? 'VS AI' : '1P CLASSIC';
      elModeTag.classList.toggle('rival', mode === 'ai');
    }
  },
  syncGamepad(count, badgeText) {
    if (!elPadBadge) return;
    elPadBadge.classList.toggle('hidden', count === 0);
    if (count > 0) elPadBadge.textContent = badgeText;
  },
  showOverlay(name) {
    ovTitle?.classList.toggle('active', name === 'title');
    ovPause?.classList.toggle('active', name === 'pause');
    ovClear?.classList.toggle('active', name === 'clear');
    ovGameOver?.classList.toggle('active', name === 'gameover');
    ovVictory?.classList.toggle('active', name === 'victory');
  },
  showBanner(title, sub, status) {
    if (!bannerEl) return;
    document.getElementById('banner-title').textContent = title;
    document.getElementById('banner-sub').textContent = sub;
    document.getElementById('banner-status').textContent = status;
    bannerEl.classList.add('active');
  },
  hideBanner() {
    bannerEl?.classList.remove('active');
  },
  showCallout(text, kind = 'info') {
    if (!elCallout) return;
    elCallout.textContent = text;
    elCallout.className = `callout-tag ${kind}`;
  },
  hideCallout() {
    if (!elCallout) return;
    elCallout.className = 'callout-tag hidden';
  },
  updateHud({ score, hiScore, timer, raceNum, courseName, isPlaying }) {
    if (elScore) elScore.textContent = String(Math.floor(score)).padStart(6, '0');
    if (elHigh) elHigh.textContent = String(Math.floor(hiScore)).padStart(6, '0');
    if (elTime) {
      const sec = Math.ceil(timer);
      elTime.textContent = String(sec).padStart(2, '0');
      elTime.classList.toggle('danger', isPlaying && sec <= 10);
    }
    if (elRace) elRace.textContent = `R${raceNum} · ${courseName}`;
  },
  showCourseClear({ raceNum, courseName, timeBonus, courseBonus, cleanBonus, rivalBonus, wonRival, nextCourseName, nextCarry }) {
    document.getElementById('clear-heading').textContent = `RACE ${raceNum} · ${courseName} CLEAR!`;
    document.getElementById('clear-time-bonus').textContent = `+${timeBonus}`;
    document.getElementById('clear-course-bonus').textContent = `+${courseBonus}`;
    const cleanRow = document.getElementById('clear-clean-row');
    if (cleanRow) {
      cleanRow.classList.toggle('hidden', cleanBonus <= 0);
      document.getElementById('clear-clean-bonus').textContent = `+${cleanBonus}`;
    }
    const rivalRow = document.getElementById('clear-rival-row');
    if (rivalRow) {
      rivalRow.classList.toggle('hidden', !wonRival);
      document.getElementById('clear-rival-bonus').textContent = `+${rivalBonus} & +5s`;
    }
    const nextEl = document.getElementById('clear-next');
    if (nextEl) {
      nextEl.textContent = nextCourseName
        ? `NEXT: ${nextCourseName} (${nextCarry}s)`
        : 'PREPARING FINAL TROPHY...';
    }
    this.showOverlay('clear');
  },
  showGameOver({ score, hiScore, race }) {
    document.getElementById('go-score').textContent = String(Math.floor(score)).padStart(6, '0');
    document.getElementById('go-high').textContent = String(Math.floor(hiScore)).padStart(6, '0');
    document.getElementById('go-race').textContent = race;
    this.showOverlay('gameover');
  },
  showVictory({ score, hiScore, deaths }) {
    document.getElementById('vic-score').textContent = String(Math.floor(score)).padStart(6, '0');
    document.getElementById('vic-high').textContent = String(Math.floor(hiScore)).padStart(6, '0');
    document.getElementById('vic-deaths').textContent = String(deaths);
    this.showOverlay('victory');
  },
};

const game = new MarbleGame({ renderer, audio, input, ui, initialMode, isPortalDemo });

// Wire keyboard/gamepad actions
input.onAction = (action, payload) => {
  if (action === 'pointer_lock_changed') {
    if (btnLock) {
      btnLock.textContent = payload ? 'LOCK ON' : 'LOCK';
      btnLock.classList.toggle('active', Boolean(payload));
    }
    return;
  }

  if (game.isPortalDemo && ['start_or_confirm', 'escape'].includes(action)) {
    returnToArcade();
    return;
  }

  if (action === 'start_or_confirm') {
    if (game.state === 'attract' || game.state === 'gameover' || game.state === 'victory') {
      game.startNewGame();
    } else if (game.state === 'course_clear') {
      game.advanceFromCourseClear();
    } else if (game.state === 'paused') {
      game.togglePause();
    }
  } else if (action === 'pause') {
    game.togglePause();
  } else if (action === 'restart') {
    if (game.state !== 'attract') game.restartGame();
  } else if (action === 'camera') {
    const modeName = renderer.cycleCameraMode();
    if (btnCam) btnCam.textContent = `CAM ${modeName}`;
    audio.playUiClick();
  } else if (action === 'music') {
    const m = audio.toggleMusic();
    notifyMusicSync(m);
    syncAudioButtons();
  } else if (action === 'mute') {
    const m = audio.toggleMute();
    notifyMuteSync(m);
    syncAudioButtons();
  } else if (action === 'escape') {
    if (game.state === 'playing') {
      game.togglePause();
    } else if (game.state === 'paused') {
      game.togglePause();
    } else {
      returnToArcade();
    }
  }
};

// Button bindings
document.getElementById('btn-start')?.addEventListener('click', () => {
  audio.playUiClick();
  game.startNewGame();
});
document.getElementById('btn-continue')?.addEventListener('click', () => {
  audio.playUiClick();
  game.advanceFromCourseClear();
});
document.getElementById('btn-resume')?.addEventListener('click', () => {
  audio.playUiClick();
  game.togglePause();
});
document.getElementById('btn-restart-pause')?.addEventListener('click', () => {
  audio.playUiClick();
  game.restartGame();
});
document.getElementById('btn-pause-menu')?.addEventListener('click', () => returnToArcade());
document.getElementById('btn-play-again')?.addEventListener('click', () => {
  audio.playUiClick();
  game.startNewGame();
});
document.getElementById('btn-go-menu')?.addEventListener('click', () => returnToArcade());
document.getElementById('btn-vic-again')?.addEventListener('click', () => {
  audio.playUiClick();
  game.startNewGame();
});
document.getElementById('btn-vic-menu')?.addEventListener('click', () => returnToArcade());

btnArcade?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  returnToArcade();
});
btnCam?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  const modeName = renderer.cycleCameraMode();
  btnCam.textContent = `CAM ${modeName}`;
  audio.playUiClick();
});
btnLock?.addEventListener('click', (e) => {
  e.currentTarget.blur();
  audio.unlock();
  input.togglePointerLock();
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

// Return from portal attract demo on pointer click anywhere
if (isPortalDemo) {
  window.addEventListener('pointerdown', () => returnToArcade(), { once: true });
}

// Main RAF loop
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  game.step(dt);
}
requestAnimationFrame(loop);
