import { PacmanEngine } from './game/engine.js';
import { PacmanScene } from './render/scene.js';
import { SoundManager } from './audio/soundManager.js';
import { InputManager } from './input/inputManager.js';
import { TacticalMiniMap } from './ui/minimap.js';
import { HudController } from './ui/hud.js';

function boot() {
  const container = document.getElementById('canvas-container');
  const minimapCanvas = document.getElementById('minimap-canvas');

  const engine = new PacmanEngine();
  const scene = new PacmanScene(container, engine);
  const sound = new SoundManager(engine);
  const minimap = new TacticalMiniMap(minimapCanvas, engine, scene);

  let hud = null;

  const input = new InputManager(engine, {
    onStart: () => {
      sound.playUiClick();
      engine.startNewGame();
    },
    onPause: () => {
      sound.unlock();
      engine.togglePause();
    },
    onCamera: () => {
      sound.playUiClick();
      hud?.cycleCamera();
    },
    onTheme: () => {
      sound.playUiClick();
      hud?.cycleTheme();
    },
    onMute: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      hud?.updateMuteButton(muted);
    },
    onUnlockAudio: () => {
      sound.unlock();
    },
    onGamepadStatus: (connected, name) => {
      hud?.setGamepadStatus(connected, name);
    },
  });

  hud = new HudController(engine, scene, sound, input);

  // Render the 4 ghost portraits on the Title Screen using our HD sprite library!
  const castRow = document.getElementById('title-ghost-cast');
  if (castRow) {
    const cast = [
      { id: 'blinky', name: 'BLINKY', nick: 'SHADOW', color: '#ff3b3b' },
      { id: 'pinky', name: 'PINKY', nick: 'SPEEDY', color: '#ff88d1' },
      { id: 'inky', name: 'INKY', nick: 'BASHFUL', color: '#1ef4ff' },
      { id: 'clyde', name: 'CLYDE', nick: 'POKEY', color: '#ff9d2e' },
    ];
    for (const c of cast) {
      const card = document.createElement('div');
      card.className = 'ghost-card';
      const imgUrl = scene.sprites.ghosts[c.id].right[0].image.toDataURL('image/png');
      card.innerHTML = `
        <img src="${imgUrl}" alt="${c.name}" />
        <span class="ghost-name" style="color:${c.color}">${c.name}</span>
        <span class="ghost-nick">"${c.nick}"</span>
      `;
      castRow.appendChild(card);
    }
  }

  // Responsive resize handling (desktop, iPad rotation, phone resize)
  window.addEventListener('resize', () => scene.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => scene.resize(), 120));

  // Main fixed-step friendly animation loop
  let lastTime = performance.now();
  let totalTime = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    totalTime += dt;

    input.pollGamepads();
    engine.update(dt);
    sound.update();
    scene.update(dt);
    minimap.render(totalTime);
    hud.update();
  }

  requestAnimationFrame(frame);
}

boot();
