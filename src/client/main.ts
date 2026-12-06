import './styles.css';
import { Game } from './core/Game';

function showFatal(message: string): void {
  const boot = document.getElementById('boot-screen');
  if (boot) {
    boot.classList.remove('gone');
    boot.innerHTML = `
      <div class="boot-logo">LOOP<span>HUNT</span></div>
      <div class="boot-text" style="max-width:560px;text-align:center;line-height:1.8;color:#ff8a9d">
        ${message}
      </div>
    `;
  }
}

function boot(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) {
    showFatal('FATAL: INTERFACE SHELL MISSING');
    return;
  }

  // Friendly WebGL capability check before Three.js tries to initialise.
  try {
    const test = document.createElement('canvas');
    const gl = test.getContext('webgl2') ?? test.getContext('webgl');
    if (!gl) {
      showFatal('WEBGL UNAVAILABLE — ENABLE HARDWARE ACCELERATION AND RELOAD');
      return;
    }
  } catch {
    showFatal('WEBGL UNAVAILABLE — THIS BROWSER CANNOT RUN LOOP HUNT');
    return;
  }

  try {
    new Game(canvas, uiRoot);
  } catch (err) {
    console.error('[loophunt] boot failure', err);
    showFatal('TEMPORAL CORE FAILED TO INITIALISE — CHECK THE BROWSER CONSOLE');
  }
}

window.addEventListener('error', (e) => {
  console.error('[loophunt] uncaught', e.error ?? e.message);
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
