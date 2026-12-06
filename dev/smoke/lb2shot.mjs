// [lb2] Leaderboard in the real game with the online store MOCKED (page.route: the live board is never contacted): a finished
// run on a newer map posts, the results column and the LEADERBOARDS page (car + date columns) are screenshotted, and the
// PUT body is checked. Muted; takes a free headless slot (/tmp/dw_headless.lock or lock2) itself.
//   node dev/smoke/lb2shot.mjs <port> <outdir> [map=karst] [board.json]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5321', out = '.', MAP = 'karst', boardFile] = process.argv.slice(2);
// [slots] either of the two headless slots, never both
const SLOTS = ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']; let held = null;
const release = () => { if (held) { const l = held; held = null; try { fs.rmdirSync(l); } catch (e) { /* gone */ } } };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { release(); process.exit(1); });
while (!held) { for (const l of SLOTS) { try { fs.mkdirSync(l); held = l; break; } catch (e) { /* taken */ } } if (!held) await new Promise((r) => setTimeout(r, 400)); }
fs.mkdirSync(out, { recursive: true });
let data = { v: 1, maps: {} };
if (boardFile && fs.existsSync(boardFile)) { const o = JSON.parse(fs.readFileSync(boardFile, 'utf8')); if (o && o.data) data = o.data; }
const day = (d) => `2026-12-0${d}T12:00:00.000Z`;
data.maps[MAP] = [...(data.maps[MAP] || []), { name: 'Oligga', score: 21000, car: 'Kessler Sturm RS', created_at: day(4) }, { name: 'Kai', score: 15500, car: 'Hoshi Spindle RE', created_at: day(5) }, { name: 'Mira', score: 9100, car: 'Kessler Rival GT', created_at: day(5) }];
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  const net = { get: 0, put: 0, body: null, other: [] };
  await ctx.route('https://api.restful-api.dev/**', async (r) => {
    const q = r.request();
    if (q.method() === 'PUT') { net.put++; net.body = JSON.parse(q.postData() || '{}'); data = net.body.data; return r.fulfill({ status: 200, contentType: 'application/json', body: q.postData() }); }
    net.get++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'mock', name: 'driftworld-leaderboard-v1', data }) });
  });
  await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); localStorage.setItem('driftworld.lb.name', 'silas'); } catch (e) { /* */ } });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${port}/?dev&mute&map=${MAP}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 120000 });
  await p.evaluate((id) => window.__game.start(id), MAP);
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const g = window.__game; g.scoring.score = 18250; g.finish(); g.state = 'results'; g.hud.show(false); g.menus.showResults(g.results); });
  await p.waitForFunction(() => document.querySelectorAll('.rs-lbp .lbp-r').length >= 10, null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/lb2_results_${MAP}.jpg`, quality: 82 });
  const res = await p.evaluate(() => ({ rows: [...document.querySelectorAll('.rs-lbp .lbp-r')].map((r) => r.textContent.trim().replace(/\s+/g, ' ')), head: (document.querySelector('.rs-lbp .lbp-h') || {}).textContent }));
  console.log('results column', JSON.stringify(res));
  const posted = net.body && net.body.data && net.body.data.maps[MAP] || [];
  ok(net.put === 1 && posted.some((r) => r.name === 'silas' && r.score === 18250 && r.car), `the run was PUT on ${MAP} (${net.put} PUT, ${net.get} GET)`);
  ok(posted.some((r) => r.name === 'Oligga') && posted.some((r) => r.name === 'Mira'), 'the other players\' rows kept in the write');
  ok(res.rows.some((t) => /silas/i.test(t) && /18,?250/.test(t)), 'results column lists this run');
  ok(!/THIS DEVICE|SAVED COPY/.test(res.head || ''), 'results column reads online');
  // LEADERBOARDS page on the same map
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^MENU$/.test(x.textContent.trim())); b && b.click(); });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /LEADERBOARDS/.test(x.textContent)); b && b.click(); });
  await p.waitForTimeout(1200);
  await p.evaluate((id) => { const b = document.querySelector(`.lb-page [data-m="${id}"]`); b && b.click(); }, MAP);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/lb2_page_${MAP}.jpg`, quality: 82 });
  const page = await p.evaluate(() => [...document.querySelectorAll('.lb-table .lb-row:not(.hd):not(.empty)')].map((r) => [...r.children].map((c) => c.textContent.trim())));
  console.log('page rows', JSON.stringify(page));
  ok(page.length >= 4 && page.every((r) => r.length === 5), 'page rows: rank, name, car, date, score');
  ok(page.filter((r) => /silas/i.test(r[1])).length === 1, 'each player once');
  const tabs = await p.evaluate(() => [...document.querySelectorAll('.lb-page [data-m]')].map((b) => b.dataset.m));
  console.log('board tabs', tabs.join(','));
  for (const id of ['vine', 'highland', 'ring', 'karst', 'outback', 'island']) ok(tabs.includes(id), 'LEADERBOARDS has a tab for ' + id);
  // phone-size page
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/lb2_page_${MAP}_phone.jpg`, quality: 82 });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} finally { await b.close(); }
console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exitCode = fails ? 1 : 0;
