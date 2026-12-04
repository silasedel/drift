// [smoke] The PRESS ANY KEY gate and the title drop: time to the gate, then the intro hit time after the key press and the
// music buffers started. 'patch' logs AudioBufferSourceNode starts. Silent through --mute-audio.   node dev/smoke/gate2.mjs [patch] [urlSuffix]
import { chromium } from 'playwright-core';
const patch = process.argv[2] === 'patch';
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = []; p.on('pageerror', e => logs.push('PAGEERR '+String(e.stack||e).slice(0,600))); p.on('console', m => { if (m.type()==='error') logs.push('ERR '+m.text().slice(0,300)); });
  if (patch) await p.addInitScript(() => { window.__starts = []; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (w=0, off=0, ...r) { if (this.buffer && this.buffer.duration > 0.3) window.__starts.push({ dur: +this.buffer.duration.toFixed(2), when: +(+w).toFixed(3), off: +(+off).toFixed(3), now: +this.context.currentTime.toFixed(3), pressed: !!window.__press }); return o.call(this, w, off, ...r); }; });
  const t0 = Date.now();
  await p.goto('http://localhost:5195/'+(process.argv[3]||''), { waitUntil: 'load' });
  let ok = false;
  for (let i = 0; i < 40 && !ok; i++) { await p.waitForTimeout(1500); ok = await p.evaluate(() => !!document.querySelector('.dw-boot-press')); }
  console.log('gate', ok, ((Date.now()-t0)/1000).toFixed(1)+'s', await p.evaluate(() => window.__game && window.__game.state));
  if (ok) {
    await p.waitForTimeout(1500);
    await p.evaluate(() => { window.__press = performance.now(); });
    await p.keyboard.press('Enter');
    await p.waitForTimeout(5000);
    const r = await p.evaluate(() => { const a = window.__game.audio; return { st: window.__game.state, ctx: a.ctx && a.ctx.state, intro: window.__dwIntro && { done: window.__dwIntro.done }, hitAfterPress: window.__dwIntroHit && Math.round(window.__dwIntroHit - window.__press), cur: a._mCur && { file: a._mCur.song && a._mCur.song.file, t0: a._mCur.t0 }, now: a.ctx && a.ctx.currentTime, starts: (window.__starts||[]).filter(s => s.pressed) }; });
    console.log(JSON.stringify(r, null, 1));
  }
  console.log(logs.slice(0, 10).join('\n'));
} finally { await b.close(); }
