// DRIFT WORLD entry: the game, or the phone-controller page when the URL carries ?pad=CODE.
import { noZoom } from './ui/nozoom.js';

noZoom();   // [ui] no pinch or double-tap zoom on touch screens, game and phone controller alike
const params = new URLSearchParams(location.search);
const padCode = params.get('pad');
const fail = (e) => { console.error(e); document.getElementById('ui').innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#ff2d55;font-family:sans-serif;padding:30px;text-align:center">Failed to start: ${e && e.message}</div>`; };
if (padCode !== null || location.pathname.endsWith('/pad')) {
  import('./pad.js').then(({ startPad }) => startPad((padCode || '').toUpperCase())).catch(fail);
} else {
  import('./game.js').then(async ({ Game }) => {
    const game = new Game(); window.__game = game;
    try { await game.boot(); } catch (e) { fail(e); }
  }).catch(fail);
}
