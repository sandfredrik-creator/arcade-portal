import { PacmanEngine } from './engine.js';
import { PacmanScene } from './scene.js';
import { SoundManager } from './sound.js';
import { InputManager } from './input.js';
import { TacticalMiniMap } from './minimap.js';
import { HudController } from './hud.js';
import { notifyMuteSync } from '../../../shared/bridge/cabinetBridge.js';

export class PacmanGameController {
  constructor(container, onReturnMenu, options = {}) {
    this.container = container;
    this.onReturnMenu = onReturnMenu;
    this.isIdleDemo = Boolean(options.isIdleDemo);
    this.demoElapsed = 0;
    this.demoMaxSeconds = options.maxDemoSeconds || 32;
    this.disposed = false;
    this.rafId = null;

    // Show Pac-Man HUD elements and hide Bomberman-only elements
    document.getElementById('hud-top')?.classList.remove('hidden');
    document.getElementById('minimap-panel')?.classList.remove('hidden');
    document.getElementById('bm-stats-bar')?.classList.add('hidden');
    document.getElementById('bm-attract-ai')?.classList.add('hidden');
    document.getElementById('btn-detonate-touch')?.classList.add('hidden');
    document.getElementById('btn-music')?.classList.add('hidden');

    const titleEl = document.getElementById('attract-title');
    if (titleEl) titleEl.innerHTML = 'PAC-MAN';
    const promptEl = document.getElementById('btn-play');
    if (promptEl) promptEl.textContent = this.isIdleDemo ? 'DEMO · PRESS START' : 'PRESS START';
    const hintsEl = document.getElementById('attract-hints');
    if (hintsEl) {
      hintsEl.textContent = '';
    }
    const levelLbl = document.getElementById('hud-level-label');
    if (levelLbl) levelLbl.textContent = 'STAGE';
    const jumpBtn = document.getElementById('btn-jump-touch');
    if (jumpBtn) jumpBtn.textContent = 'JUMP';

    const minimapCanvas = document.getElementById('minimap-canvas');

    this.engine = new PacmanEngine();
    this.scene = new PacmanScene(container, this.engine);
    this.sound = new SoundManager(this.engine);
    this.minimap = new TacticalMiniMap(minimapCanvas, this.engine, this.scene);

    let hud = null;
    this.input = new InputManager(this.engine, {
      onStart: () => {
        if (this.isIdleDemo) {
          this.onReturnMenu?.();
          return;
        }
        this.sound.playUiClick();
        this.engine.startNewGame();
      },
      onPause: () => {
        this.sound.unlock();
        this.engine.togglePause();
      },
      onReturnMenu: () => {
        this.sound.playUiClick();
        this.onReturnMenu?.();
      },
      onCamera: () => {
        this.sound.playUiClick();
        hud?.cycleCamera();
      },
      onTheme: () => {
        this.sound.playUiClick();
        hud?.cycleTheme();
      },
      onMute: () => {
        this.sound.unlock();
        const muted = this.sound.toggleMute();
        notifyMuteSync(muted);
        hud?.updateMuteButton(muted);
      },
      onCrt: () => {
        document.getElementById('btn-crt')?.click();
      },
      onUnlockAudio: () => {
        this.sound.unlock();
      },
      onGamepadStatus: (connected, name) => {
        hud?.setGamepadStatus(connected, name);
      },
      isFpvMode: () => this.scene.isFpvMode(),
    });

    hud = new HudController(this.engine, this.scene, this.sound, this.input, onReturnMenu);
    this.hud = hud;

    if (this.isIdleDemo) {
      this.engine.on('demoEnded', () => {
        if (!this.disposed) this.onReturnMenu?.();
      });
    }

    this.onResize = () => this.scene.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);

    this.lastTime = performance.now();
    this.totalTime = 0;
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  loop(now) {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.totalTime += dt;

    if (this.isIdleDemo) {
      this.demoElapsed += dt;
      if (this.demoElapsed >= this.demoMaxSeconds) {
        this.onReturnMenu?.();
        return;
      }
    }

    this.input.pollGamepads();
    this.engine.update(dt);
    this.sound.update();
    this.scene.update(dt);
    this.minimap.render(this.totalTime);
    this.hud.update();
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    this.input.dispose();
    this.hud.dispose();
    this.sound.dispose();
    this.scene.dispose();
    document.getElementById('btn-music')?.classList.remove('hidden');
    document.getElementById('minimap-panel')?.classList.add('hidden');
  }
}
