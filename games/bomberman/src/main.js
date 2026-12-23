import { BombermanGameController } from './controller.js';
import { initCabinetBridge, returnToArcade } from '../../../shared/bridge/cabinetBridge.js';

const params = new URLSearchParams(window.location.search);
const isIdleDemo = params.get('demo') === '1';
const rawAi = params.get('ai');
const aiParam = rawAi === 'multi' ? 'multi' : (rawAi !== null && Number.isFinite(parseInt(rawAi, 10)) ? parseInt(rawAi, 10) : 3);

document.body.dataset.game = 'bomberman';

const controller = new BombermanGameController(
  document.getElementById('canvas-container'),
  aiParam,
  returnToArcade,
  { isIdleDemo, maxDemoSeconds: 32 }
);

initCabinetBridge({
  onMusicChange: (muted) => {
    controller.sound.setMusicMuted(muted);
    controller.syncButtons();
  },
});
