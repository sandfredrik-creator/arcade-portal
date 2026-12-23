import { PacmanGameController } from './controller.js';
import { initCabinetBridge, returnToArcade } from '../../../shared/bridge/cabinetBridge.js';

const params = new URLSearchParams(window.location.search);
const isIdleDemo = params.get('demo') === '1';

document.body.dataset.game = 'pacman';
initCabinetBridge();

new PacmanGameController(
  document.getElementById('canvas-container'),
  returnToArcade,
  { isIdleDemo, maxDemoSeconds: 32 }
);
