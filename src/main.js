import './ui/style.css';

const params = new URLSearchParams(location.search);
const padCode = params.get('pad');
if (padCode !== null || location.pathname.endsWith('/pad')) {
  import('./controller/pad.js').then(({ startPad }) => startPad((padCode || '').toUpperCase()));
} else {
  import('./game/game.js').then(async ({ Game }) => {
    const game = new Game();
    window.__game = game;
    const canvas = document.getElementById('game');
    canvas.addEventListener('click', () => {
      if (game.state === 'play' && !game.isTouch && !document.pointerLockElement) canvas.requestPointerLock?.();
    });
    try { await game.boot(); }
    catch (e) {
      console.error(e);
      document.getElementById('ui').innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#46e6ff;font-family:sans-serif;padding:30px;text-align:center;pointer-events:auto">Failed to start: ${e.message}</div>`;
    }
  });
}
