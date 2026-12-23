import { AsteroidsGameController } from './controller.js';
import { initCabinetBridge, returnToArcade } from '../../../shared/bridge/cabinetBridge.js';

const params = new URLSearchParams(window.location.search);
const isIdleDemo = params.get('demo') === '1';

document.body.dataset.game = 'asteroids';

const controller = new AsteroidsGameController(
  document.getElementById('canvas-container'),
  returnToArcade,
  { isIdleDemo, maxDemoSeconds: 32 }
);

initCabinetBridge({
  onMusicChange: (muted) => {
    controller.sound.setMusicMuted(muted);
    controller.syncButtons();
  },
});
