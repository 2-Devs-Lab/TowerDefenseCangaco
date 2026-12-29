import { EventBus, GameEngine, GameState, GAME_PHASE } from './core/index.js';
import { SceneManager, IsometricCamera, DemoDiorama } from './scene/index.js';

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    throw new Error('Canvas #game-canvas não encontrado.');
  }

  const eventBus = new EventBus();
  const gameState = new GameState(eventBus);
  gameState.setPhase(GAME_PHASE.PLAYING);

  const sceneManager = new SceneManager(canvas);
  const isoCamera = new IsometricCamera(canvas);
  sceneManager.onResize((w, h) => isoCamera.resize(w, h));

  const diorama = new DemoDiorama(sceneManager.scene);

  const engine = new GameEngine({ gameState, eventBus });
  engine.addRealtimeUpdater((rawDt) => isoCamera.update(rawDt));
  engine.addSimUpdater((simDt) => diorama.update(simDt));
  engine.addRenderer(() => sceneManager.render(isoCamera.camera));

  // Conecta HUD base da EPIC-01
  const fpsEl = document.getElementById('hud-fps');
  const stateEl = document.getElementById('hud-state');
  const pauseBtn = document.getElementById('btn-pause');
  const resetCamBtn = document.getElementById('btn-reset-cam');
  const speedButtons = [1, 2, 4].map((s) => ({
    speed: s,
    el: document.getElementById(`btn-speed-${s}`),
  }));

  eventBus.on('engine:fps', ({ fps }) => {
    if (fpsEl) fpsEl.textContent = `${fps} FPS`;
  });

  eventBus.on('state:phase', ({ phase }) => {
    if (stateEl) stateEl.textContent = phase;
    if (pauseBtn) {
      pauseBtn.textContent = phase === GAME_PHASE.PAUSED ? 'Retomar' : 'Pausar';
      pauseBtn.classList.toggle('danger', phase === GAME_PHASE.PAUSED);
    }
  });

  eventBus.on('state:speed', ({ speed }) => {
    for (const btn of speedButtons) {
      btn.el?.classList.toggle('active', btn.speed === speed);
    }
  });

  for (const btn of speedButtons) {
    btn.el?.addEventListener('click', () => gameState.setSpeed(btn.speed));
  }

  pauseBtn?.addEventListener('click', () => gameState.togglePause());
  resetCamBtn?.addEventListener('click', () => isoCamera.resetView());

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      gameState.togglePause();
    } else if (e.key === 'r' || e.key === 'R') {
      isoCamera.resetView();
    }
  });

  // Expõe referência controlada para inspeção/debug
  window.__VOLANTE__ = { eventBus, gameState, engine, sceneManager, isoCamera };

  engine.start();
}

bootstrap();
