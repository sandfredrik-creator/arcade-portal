// BOWLING PRO 3D — Entry Point & Cabinet Portal Wiring

import {
  initCabinetBridge,
  notifyMusicSync,
  notifyMuteSync,
  returnToArcade,
} from '../../../shared/bridge/cabinetBridge.js';
import { BowlingAudio } from './audio.js';
import { BowlingGame } from './game.js';
import { BowlingInput } from './input.js';
import { BowlingJumbotron } from './jumbotron.js';
import { BowlingRenderer } from './renderer.js';

const params = new URLSearchParams(window.location.search);
const initialMode = params.get('mode') || 'ai-pro';
const isPortalDemo = params.get('demo') === '1';

const canvas = document.getElementById('game-canvas');
const elPlayerTabs = document.getElementById('player-tabs');
const elFramesGrid = document.getElementById('frames-grid');
const elHigh = document.getElementById('hud-high');
const elCallout = document.getElementById('hud-callout');
const elPadBadge = document.getElementById('gamepad-badge');

const dockEl = document.getElementById('bowler-dock');
const spinInput = document.getElementById('input-spin');
const powerFillEl = document.getElementById('power-meter-fill');
const btnStepLeft = document.getElementById('btn-step-left');
const btnStepRight = document.getElementById('btn-step-right');
const btnThrowHold = document.getElementById('btn-throw-hold');
const btnBallStyle = document.getElementById('btn-ball-style');

const ovTitle = document.getElementById('overlay-title');
const ovPause = document.getElementById('overlay-pause');
const ovGameOver = document.getElementById('overlay-gameover');

const btnArcade = document.getElementById('btn-arcade');
const btnCam = document.getElementById('btn-cam');
const btnTheme = document.getElementById('btn-theme');
const btnMusic = document.getElementById('btn-music');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');

const jumbotron = new BowlingJumbotron();
const audio = new BowlingAudio();
const renderer = new BowlingRenderer(canvas, jumbotron);

let selectedSetupMode = initialMode;
let selectedAlley = 'classic';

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
  showCallout(text, tone) {
    if (!elCallout) return;
    if (!text) {
      elCallout.classList.add('hidden');
      return;
    }
    elCallout.textContent = text;
    elCallout.className = `callout-pill ${tone || ''}`;
  },
  syncGamepad(count, badgeText) {
    if (!elPadBadge) return;
    elPadBadge.classList.toggle('hidden', count === 0);
    if (count > 0) elPadBadge.textContent = badgeText;
  },
  syncBallName(name) {
    if (btnBallStyle) btnBallStyle.textContent = name;
  },
  syncControlsHud(activeParams, charging) {
    if (!dockEl) return;
    dockEl.classList.toggle('hidden', !activeParams);
    if (!activeParams) return;
    if (spinInput && document.activeElement !== spinInput) {
      spinInput.value = String(activeParams.spin.toFixed(1));
    }
    if (powerFillEl) {
      powerFillEl.style.width = `${Math.round((activeParams.power || 0.8) * 100)}%`;
      powerFillEl.style.filter = charging ? 'brightness(1.25)' : 'none';
    }
  },
  renderScoreboard(players, activeIdx, activeFrame, hiScore, fmtSym) {
    if (elHigh) elHigh.textContent = `HI ${String(hiScore).padStart(3, '0')}`;
    if (elPlayerTabs) {
      elPlayerTabs.innerHTML = '';
      players.forEach((pl, idx) => {
        const pill = document.createElement('span');
        pill.className = `player-tab ${idx === activeIdx ? 'active' : ''}`;
        pill.textContent = `${pl.name}: ${pl.total}`;
        elPlayerTabs.appendChild(pill);
      });
    }
    const active = players[activeIdx];
    if (elFramesGrid && active) {
      elFramesGrid.innerHTML = '';
      for (let f = 0; f < 10; f++) {
        const fr = active.frames[f];
        const box = document.createElement('div');
        box.className = `frame-box ${f === activeFrame ? 'active' : ''}`;

        const num = document.createElement('div');
        num.className = 'frame-num';
        num.textContent = String(f + 1);

        const rollsRow = document.createElement('div');
        rollsRow.className = 'frame-rolls';
        const slots = f === 9 ? 3 : 2;
        for (let r = 0; r < slots; r++) {
          const sym = fmtSym(fr, r, f);
          const cell = document.createElement('span');
          cell.className = 'roll-cell';
          if (sym === 'X') cell.classList.add('strike');
          else if (sym === '/') cell.classList.add('spare');
          else if (sym === '-') cell.classList.add('gutter');
          cell.textContent = sym || ' ';
          rollsRow.appendChild(cell);
        }

        const cum = document.createElement('div');
        cum.className = 'frame-cum';
        cum.textContent = fr.cumulative !== null ? String(fr.cumulative) : '';

        box.append(num, rollsRow, cum);
        elFramesGrid.appendChild(box);
      }
    }
  },
  showFinalStandings(players, hiScore) {
    const sorted = [...players].sort((a, b) => b.total - a.total);
    const goWinner = document.getElementById('go-winner');
    const goStand = document.getElementById('go-standings');
    if (goWinner) {
      goWinner.textContent = players.length === 1
        ? `FINAL SCORE: ${sorted[0].total} (HI ${hiScore})`
        : `${sorted[0].name} WINS! (${sorted[0].total} PTS)`;
    }
    if (goStand) {
      goStand.innerHTML = '';
      sorted.forEach((pl, idx) => {
        const row = document.createElement('div');
        row.className = `standing-row ${idx === 0 ? 'winner' : ''}`;
        row.innerHTML = `<span>#${idx + 1} ${pl.name}</span><span>${pl.total} pts (${pl.strikes}X / ${pl.spares}/)</span>`;
        goStand.appendChild(row);
      });
    }
  },
};

let game;
const input = new BowlingInput(
  canvas,
  (launchParams) => game?.launchPlayerShot(launchParams),
  (action) => {
    if (action === 'unlockAudio') audio.unlock();
    else if (action === 'cam') {
      const label = renderer.cycleCameraMode();
      if (btnCam) btnCam.textContent = `CAM ${label}`;
    } else if (action === 'theme') {
      selectedAlley = renderer.theme === 'classic' ? 'cosmic' : 'classic';
      renderer.setTheme(selectedAlley);
      syncAlleyButtons();
    } else if (action === 'music') {
      audio.setMusicMuted(!audio.musicMuted);
      notifyMusicSync(audio.musicMuted);
      syncAudioButtons();
    } else if (action === 'mute') {
      audio.setMuted(!audio.muted);
      notifyMuteSync(audio.muted);
      syncAudioButtons();
    } else if (action === 'pause') {
      game?.togglePause();
    } else if (action === 'startOrChargeDown') {
      if (game?.state === 'title') game.startMatch(selectedSetupMode);
      else if (game?.state === 'aiming') {
        audio.unlock();
        input.startKeyboardCharge();
      }
    }
  }
);

game = new BowlingGame({ audio, renderer, jumbotron, input, ui });
if (isPortalDemo) {
  game.setupDemoOrMode('ai-pro', true);
}

function syncAlleyButtons() {
  if (btnTheme) {
    btnTheme.textContent = selectedAlley === 'cosmic' ? 'ALLEY COSMIC' : 'ALLEY CLASSIC';
    btnTheme.classList.toggle('active', selectedAlley === 'cosmic');
  }
  document.querySelectorAll('#theme-pills [data-alley]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-alley') === selectedAlley);
  });
}

// Title Setup Listeners
document.querySelectorAll('#mode-pills [data-mode]').forEach((btn) => {
  btn.classList.toggle('active', btn.getAttribute('data-mode') === selectedSetupMode);
  btn.addEventListener('click', () => {
    selectedSetupMode = btn.getAttribute('data-mode');
    document.querySelectorAll('#mode-pills [data-mode]').forEach((b) =>
      b.classList.toggle('active', b.getAttribute('data-mode') === selectedSetupMode)
    );
  });
});

document.querySelectorAll('#theme-pills [data-alley]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedAlley = btn.getAttribute('data-alley');
    renderer.setTheme(selectedAlley);
    syncAlleyButtons();
  });
});

// Dock Controls
spinInput?.addEventListener('input', () => {
  input.spin = parseFloat(spinInput.value) || 0;
});
btnStepLeft?.addEventListener('click', () => {
  input.startX = Math.max(-0.44, input.startX - 0.08);
});
btnStepRight?.addEventListener('click', () => {
  input.startX = Math.min(0.44, input.startX + 0.08);
});
btnThrowHold?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  if (game.state === 'aiming') input.startKeyboardCharge();
});
btnThrowHold?.addEventListener('pointerup', () => input._finishKeyboardCharge());
btnThrowHold?.addEventListener('pointercancel', () => input._finishKeyboardCharge());
btnBallStyle?.addEventListener('click', () => game.cyclePlayerBall());

// Top & Overlay Buttons
document.getElementById('btn-start')?.addEventListener('click', () => game.startMatch(selectedSetupMode));
document.getElementById('btn-resume')?.addEventListener('click', () => game.togglePause());
document.getElementById('btn-restart-pause')?.addEventListener('click', () => game.startMatch(selectedSetupMode));
document.getElementById('btn-pause-menu')?.addEventListener('click', () => game.setupDemoOrMode(selectedSetupMode, false));
document.getElementById('btn-play-again')?.addEventListener('click', () => game.startMatch(selectedSetupMode));
document.getElementById('btn-go-menu')?.addEventListener('click', () => game.setupDemoOrMode(selectedSetupMode, false));

btnArcade?.addEventListener('click', () => returnToArcade());
btnCam?.addEventListener('click', () => {
  const lbl = renderer.cycleCameraMode();
  btnCam.textContent = `CAM ${lbl}`;
});
btnTheme?.addEventListener('click', () => {
  selectedAlley = renderer.theme === 'classic' ? 'cosmic' : 'classic';
  renderer.setTheme(selectedAlley);
  syncAlleyButtons();
});
btnMusic?.addEventListener('click', () => {
  audio.setMusicMuted(!audio.musicMuted);
  notifyMusicSync(audio.musicMuted);
  syncAudioButtons();
});
btnMute?.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  notifyMuteSync(audio.muted);
  syncAudioButtons();
});
btnPause?.addEventListener('click', () => game.togglePause());

window.addEventListener('resize', () => renderer.handleResize());

// Main 60fps loop
let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  game.update(dt);
}
requestAnimationFrame(loop);
