// [career] End-to-end QA as a player meets the game (muted, one headless Chromium; take /tmp/dw_headless.lock first).
//   node dev/qa_career.mjs <part> [port=5186] [outdir=.]
//   flow   fresh profile: title -> name prompt -> menu -> map select columns; every new map started, finished through the
//          `__game` hooks, results earnings / balance / bests / NEXT MAP checked; leaderboard posts MOCKED (page.route)
//   garage buy -> mods -> paint -> drive Vineyard -> back -> reload: the build persists; the shop's sound preview
//   touch  a phone-sized landscape viewport with touch: each new map's HUD + touch layer screenshotted
//   mp     two browser contexts, a lobby over the public MQTT brokers: the host picks Vineyard, the guest follows
// Prints PASS / FAIL lines and every console error, page error and HTTP >= 400 response.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [part = 'flow', PORT = '5186', OUT = '.'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const NEW = ['pg', 'vine', 'highland', 'outback'];
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function page(ctxOpts = {}, name = 'A') {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, ...ctxOpts });
  // [qa] the shared leaderboard allows ~50 requests a day per IP: answer it here instead (an empty board; a PUT echoes)
  const lb = { get: 0, put: 0, last: null };
  await ctx.route('https://api.restful-api.dev/**', async (r) => {
    const q = r.request(); if (q.method() === 'PUT') { lb.put++; lb.last = q.postData(); return r.fulfill({ status: 200, contentType: 'application/json', body: q.postData() || '{}' }); }
    lb.get++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'x', name: 'driftworld-leaderboard-v1', data: lb.last ? JSON.parse(lb.last).data : { v: 1, maps: {} } }) });
  });
  // the game keeps automated browsers (navigator.webdriver) on the device board; with the shared API mocked above it is
  // safe to let this run use the online path, so the post itself is exercised
  await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); } catch (e) { /* */ } });
  const p = await ctx.newPage(), log = { err: [], bad: [] };
  p.on('pageerror', (e) => log.err.push(`[${name}] PAGEERR ` + String(e.stack || e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error') log.err.push(`[${name}] ` + m.text().slice(0, 300)); if (/\[qa\]/.test(m.text())) console.log(m.text()); });
  p.on('response', (r) => { if (r.status() >= 400) log.bad.push(`[${name}] ${r.status()} ${r.url().replace(BASE, '')}`); });
  return { ctx, p, log, lb };
}
const shot = async (p, n) => { fs.writeFileSync(`${OUT}/${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 86 })); };
const toMenu = async (p) => {
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(600); }
};
const startMap = async (p, id, direct = false) => {
  await p.evaluate(([id, d]) => (d ? window.__game.start(id) : window.__game.menus.launch(id)), [id, direct]);
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
  await p.waitForTimeout(4500);
};
const finishMap = (p, id) => p.evaluate((id) => {
  const g = window.__game, R = g.run;
  if (g.mapId !== id) return { bad: 'map ' + g.mapId };
  if (R.circuit) for (const t of [181, 172, 152, 139]) { R.time = R.lapTime0 + t; g.lapDone(); }   // the real lap path: lap bests, toasts
  else g.scoring.score = 12000;
  g.finish(); g.state = 'results'; g.hud.show(false); g.menus.showResults(g.results);
  const nx = [...document.querySelectorAll('.rs-actions .fm-b')].map((x) => x.textContent.trim());
  return { pay: g.results.pay, money: g.career.money, best: (g.save.bests[id] || g.save.lapBests && g.save.lapBests[id]) || null, next: g.results.next, buttons: nx, earn: (document.querySelector('.rs-pay') || {}).textContent || '' };
}, id);

try {
  if (part === 'flow') {
    const { p, log, lb } = await page({}, 'fresh');
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    await shot(p, 'qa_title');
    for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(600); }
    await p.waitForTimeout(1200);
    const named = await p.evaluate(() => !!document.querySelector('.fm-modal input.lb-in'));
    ok(named, 'fresh profile: the name prompt appears on the main menu');
    if (named) { await p.fill('.fm-modal input.lb-in', 'QA TESTER'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); }
    const st0 = await p.evaluate(() => ({ money: window.__game.career.money, car: window.__game.save.car, mode: window.__game.career.mode }));
    ok(st0.money === 2500 && st0.car === 's13' && st0.mode === 'career', `fresh career: $${st0.money}, ${st0.car}, ${st0.mode}`);
    await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.mapsPage()); });
    await p.waitForTimeout(2500); await shot(p, 'qa_maps');
    const cols = await p.evaluate(() => [...document.querySelectorAll('.mp-col')].map((c) => ({ k: (c.querySelector('.mp-colh, .mp-col-head, h3, .mp-k') || {}).textContent || '', cards: [...c.querySelectorAll('.mp-card')].map((x) => (x.querySelector('.mp-name') || {}).textContent), art: [...c.querySelectorAll('.mp-thumb')].map((t) => t.classList.contains('has-art')), fit: [...c.querySelectorAll('.mp-card')].every((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; }) })));
    for (const c of cols) console.log('      column', c.k.trim().slice(0, 20), '|', c.cards.join(' / '), '| art', c.art.join(','), '| fits', c.fit);
    ok(cols.length >= 6, `map select: ${cols.length} columns`);
    ok(cols.every((c) => c.fit), 'every card fits on screen (1600x900)');
    ok(cols.every((c) => c.art.every(Boolean)), 'every card has its art');
    const prac = cols.find((c) => /PROVING/.test(c.cards[0] || ''));
    ok(!!prac, 'Proving Ground is the first PRACTICE card');
    await p.evaluate(() => window.__game.menus.back());
    const expectNext = { pg: 'lot', vine: 'heights', highland: 'redrock', outback: 'harbor' };
    for (const id of NEW) {
      const m0 = await p.evaluate(() => window.__game.career.money);
      await startMap(p, id);
      await p.evaluate(() => { const g = window.__game; g.hud.show(false); }); await p.waitForTimeout(600);
      await shot(p, `qa_play_${id}`);
      const r = await finishMap(p, id); await p.waitForTimeout(2600); await shot(p, `qa_results_${id}`);
      const want = id === 'pg' ? 0 : id === 'vine' ? 1800 + 450 : id === 'highland' ? 2250 + 560 : 200 + 450 + 800 + 1300;
      console.log(`      ${id}: pay ${JSON.stringify(r.pay && r.pay.lines)} total ${r.pay ? r.pay.total : null}, money ${m0} -> ${r.money}, best ${JSON.stringify(r.best)}, next ${r.next}`);
      ok((r.pay ? r.pay.total || 0 : 0) === want && r.money - m0 === want, `${id}: earns $${want} (got ${r.pay ? r.pay.total : 0}, balance +${r.money - m0})`);
      ok(id === 'pg' ? !r.earn : /EARNINGS/.test(r.earn), `${id}: earnings card ${id === 'pg' ? 'absent (practice)' : 'shown'}`);
      ok(id === 'pg' || !!r.best, `${id}: personal best saved`);
      ok(r.next === expectNext[id], `${id}: NEXT MAP -> ${r.next} (MAP_ORDER says ${expectNext[id]})`);
      await p.evaluate(() => window.__game.menus.leaveTo(null)); await p.waitForTimeout(1500);
    }
    await p.waitForTimeout(3000);
    console.log(`      leaderboard (mocked): ${lb.get} reads, ${lb.put} posts`, lb.last ? Object.keys(JSON.parse(lb.last).data.maps).join(',') : '');
    ok(lb.put >= 1, 'leaderboard: the runs posted to the (mocked) shared board');
    const boards = await p.evaluate(async () => { const M = window.__game.menus, m = await import('/src/drift/ui/lbui.js'); M.push(() => m.boardsPage(M)); await new Promise((r) => setTimeout(r, 1500)); return [...document.querySelectorAll('.lb-page .fm-seg button')].map((x) => x.textContent.trim()); });
    console.log('      leaderboard tabs:', boards.join(' | '));
    await shot(p, 'qa_boards');
    ok(boards.some((t) => /VINEYARD/i.test(t)) && boards.some((t) => /HIGHLAND/i.test(t)) && boards.some((t) => /KOORA/i.test(t)) && !boards.some((t) => /PROVING/i.test(t)), 'leaderboards: Vineyard, Highland and Mount Koora have boards, Proving Ground none');
    await p.evaluate(() => window.__game.menus.back());
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('driftworld.save.v1') || '{}'));
    ok(saved.career && saved.career.money === (await p.evaluate(() => window.__game.career.money)), `save: money persisted ($${saved.career && saved.career.money})`);
    console.log('ERRORS', log.err.length); log.err.slice(0, 12).forEach((e) => console.log('  ', e));
    console.log('HTTP>=400', log.bad.length); log.bad.slice(0, 20).forEach((e) => console.log('  ', e));
  } else if (part === 'garage') {
    const { p, log } = await page({}, 'garage');
    await p.addInitScript(() => { try { if (!sessionStorage.getItem('qa_seeded')) { sessionStorage.setItem('qa_seeded', '1'); localStorage.setItem('driftworld.lb.name', 'QA TESTER'); } } catch (e) { /* */ } });
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' }); await toMenu(p);
    await p.evaluate(() => { const g = window.__game; g.save.career.money = 60000; const M = g.menus; M.push(() => M.garagePage()); g.selectCar('ae86'); });
    // [qa] the garage shows a picked car once its model is loaded (onCarShown): wait for that, not a fixed 7 s (a slow load left the
    // owned S13 on show, whose primary is DONE, so the BUY modal never came)
    await p.waitForFunction(() => window.__game.modelId === 'ae86' && !window.__game._carPend, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    console.log("      garage primary:", await p.evaluate(() => (document.querySelector(".fg-acts .fm-b.primary") || {}).textContent));
    // buy through the real button and modal
    await p.click('.fg-acts .fm-b.primary'); await p.waitForTimeout(600); await shot(p, 'qa_buy_modal');
    await p.click('.fm-modal .fm-actions .fm-b.primary'); await p.waitForTimeout(800);
    const owned = await p.evaluate(() => ({ own: window.__game.career.ownsCareer('ae86'), money: window.__game.career.money }));
    ok(owned.own && owned.money === 60000 - 26000, `buy: AE86 owned, $${owned.money} left`);
    // mods through the shop: open it, buy a part with its card + modal, preview a sound
    await p.click('.fg-shopb'); await p.waitForTimeout(2500);
    const card = await p.$('.sh-part[data-nav]:not(.stock):not(.on)'); const name = await card.evaluate((x) => x.querySelector('.nm').textContent);
    await card.click(); await p.waitForTimeout(500); await p.click('.fm-modal .fm-actions .fm-b.primary'); await p.waitForTimeout(1500);
    const fitted = await p.evaluate(() => window.__game.career.installed('ae86'));
    ok(Object.keys(fitted).length === 1, `shop: bought and fitted "${name}" -> ${JSON.stringify(fitted)}`);
    await p.evaluate(() => { const g = window.__game, C = g.career, c = g.carOf('ae86'); for (const id of ['catback', 'turboS', 'coilS', 'gtwing', 'rBronze', 'hooks']) { C.buyPart('ae86', id); C.install('ae86', id, c._info); } g.modsChanged('ae86'); g.menus.render(); });
    await p.waitForTimeout(2500);
    const nMods = await p.evaluate(() => Object.keys(window.__game.career.installed('ae86')).length);   // (the SR20 swap makes the turbo kit unfit: it comes off)
    const play = await p.$('.sh-play'); if (play) { await play.click(); await p.waitForTimeout(400); }
    const rev = await p.evaluate(() => !!window.__game._rev); ok(!!play && rev, 'shop: the HEAR button starts the sound preview (muted)');
    await p.waitForTimeout(3800); ok(!(await p.evaluate(() => !!window.__game._rev)), 'shop: the preview ends and the car voice is restored');
    await shot(p, 'qa_shop');
    // paint through the paint shop
    await p.evaluate(async () => { const M = window.__game.menus; M.back(); const m = await import('/src/drift/ui/shop.js'); M.push(() => m.paintShopPage(M)); }); await p.waitForTimeout(2000);
    await p.evaluate(() => { const sw = [...document.querySelectorAll('.ps-sw')].find((x) => x._hex === '#1c4ea0'); sw.click(); const f = [...document.querySelectorAll('.ps-fin button')].find((x) => x._f === 'pearl'); f.click(); });
    await p.click('.ps-foot .fm-b'); await p.waitForTimeout(500); const modal = await p.$('.fm-modal .fm-b.primary'); if (modal) await modal.click(); await p.waitForTimeout(800);
    const paint = await p.evaluate(() => window.__game.paintOf('ae86')); ok(paint.hex === '#1c4ea0' && paint.finish === 'pearl', `paint: ${JSON.stringify(paint)}`);
    await shot(p, 'qa_paint');
    // drive Vineyard in it, finish, back to the garage
    await p.evaluate(() => window.__game.menus.hideAll());
    await startMap(p, 'vine');
    const drv = await p.evaluate(() => ({ car: window.__game.save.car, hp: Math.round(window.__game.veh.S.powerKW * 1.341), turbo: window.__game.veh.S.turbo }));
    ok(drv.car === 'ae86' && drv.turbo && drv.hp > 160, `drive: Vineyard in the modded AE86 (${drv.hp} hp, turbo ${drv.turbo})`);
    await shot(p, 'qa_drive_vine');
    await finishMap(p, 'vine'); await p.waitForTimeout(2000);
    await p.evaluate(() => window.__game.menus.leaveTo('garage')); await p.waitForTimeout(6000);
    const back = await p.evaluate(() => ({ view: window.__game.menus.view, car: window.__game.save.car, mods: Object.keys(window.__game.career.installed('ae86')).length, paint: window.__game.paintOf('ae86').hex }));
    ok(back.view === 'garage' && back.car === 'ae86' && back.mods === nMods && back.paint === '#1c4ea0', `back in the garage: ${JSON.stringify(back)}`);
    await shot(p, 'qa_garage_back');
    await p.waitForTimeout(1200); await p.reload({ waitUntil: 'load' }); await toMenu(p);
    const after = await p.evaluate(() => ({ car: window.__game.save.car, mods: Object.keys(window.__game.career.installed('ae86')).length, owned: window.__game.career.ownsCareer('ae86') }));
    ok(after.car === 'ae86' && after.mods === nMods && after.owned, `after a reload: ${JSON.stringify(after)}`);
    console.log('ERRORS', log.err.length); log.err.slice(0, 12).forEach((e) => console.log('  ', e));
    console.log('HTTP>=400', log.bad.length); log.bad.slice(0, 20).forEach((e) => console.log('  ', e));
  } else if (part === 'touch') {
    const { p, log } = await page({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'touch');
    await p.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'QA TESTER'); } catch (e) { /* */ } });
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
    // taps only: a key press tells the game a keyboard is attached, and Auto then switches to the computer UI
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.touchscreen.tap(420, 200); await p.waitForTimeout(600); }
    await p.waitForTimeout(800); await shot(p, 'qa_touch_menu');
    ok(await p.evaluate(() => window.__game.isTouch), 'touch: the game runs the phone UI');
    for (const id of NEW) {
      await startMap(p, id, true); await p.waitForTimeout(1500);
      const ov = await p.evaluate(() => {   // [qa] HUD boxes that overlap each other (visible, not the full-screen layers)
        const els = [...document.querySelectorAll('#ui .dh *, #ui .td *, #ui .pd *')].filter((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 8 && r.height > 8 && r.width < innerWidth * 0.6 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && e.children.length === 0 && e.textContent.trim(); });
        const hits = []; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].getBoundingClientRect(), c = els[j].getBoundingClientRect(); if (els[i].contains(els[j]) || els[j].contains(els[i])) continue; const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (w > 4 && h > 4) hits.push(`${els[i].className || els[i].tagName}:"${els[i].textContent.trim().slice(0, 12)}" x ${els[j].className || els[j].tagName}:"${els[j].textContent.trim().slice(0, 12)}"`); }
        return { n: els.length, hits: hits.slice(0, 6), touch: !!document.querySelector('#ui .td, #ui .pd, #ui [class*="touch"]') };
      });
      console.log(`      ${id}: ${ov.n} HUD text boxes, overlaps: ${ov.hits.length ? ov.hits.join(' | ') : 'none'}`);
      ok(!ov.hits.length, `touch ${id}: no overlapping HUD text`);
      await shot(p, `qa_touch_${id}`);
      await p.evaluate(() => { const g = window.__game; g.toMenu(); }); await p.waitForTimeout(1200);
    }
    // the phone-as-controller page (what the QR code opens): it must come up on a phone without errors
    const pad = await p.context().newPage(); pad.on('pageerror', (e) => log.err.push('[pad] PAGEERR ' + String(e).slice(0, 200)));
    await pad.goto(`${BASE}/?pad=QATS&mute`, { waitUntil: 'load' }); await pad.waitForTimeout(4000); await shot(pad, 'qa_phone_pad');
    ok(await pad.evaluate(() => document.body.innerText.length > 0 || document.querySelectorAll('canvas, button').length > 0), 'phone controller page renders');
    console.log('ERRORS', log.err.length); log.err.slice(0, 12).forEach((e) => console.log('  ', e));
  } else if (part === 'mp') {
    const A = await page({}, 'host'), B = await page({}, 'guest');
    for (const X of [A, B]) { await X.p.addInitScript((n) => { try { localStorage.setItem('driftworld.lb.name', n); } catch (e) { /* */ } }, X === A ? 'QA HOST' : 'QA GUEST'); await X.p.goto(`${BASE}/?mute`, { waitUntil: 'load' }); await toMenu(X.p); }
    // the host drives a modded car (a swap, a turbo, aero, paint): the guest's ghost of it must not break anything
    await A.p.evaluate(() => { const g = window.__game, C = g.career; g.setMode('creative'); const c = g.carOf('s13'); for (const id of ['sw_2jz', 'gtwing', 'r5Chrome', 'glowBlue']) C.install('s13', id, c._info); g.modsChanged('s13'); g.setPaint('#2b1846', 'pearl'); });
    const code = await A.p.evaluate(() => { const mp = window.__game.mp; mp.create(); return mp.code; });
    await A.p.waitForTimeout(2500);
    await B.p.evaluate((c) => window.__game.mp.join(c), code);
    let both = false; for (let i = 0; i < 30 && !both; i++) { await A.p.waitForTimeout(1000); both = await A.p.evaluate(() => window.__game.mp.list().length > 0) && await B.p.evaluate(() => window.__game.mp.list().length > 0); }
    ok(both, `lobby ${code}: host and guest see each other over the public brokers`);
    if (both) {
      await A.p.evaluate(() => window.__game.menus.launch('vine'));
      let guest = null; for (let i = 0; i < 90; i++) { await B.p.waitForTimeout(1000); guest = await B.p.evaluate(() => ({ map: window.__game.mapId, st: window.__game.state })); if (guest.map === 'vine' && ['countdown', 'play'].includes(guest.st)) break; }
      ok(guest && guest.map === 'vine', `guest followed the host to ${guest && guest.map} (${guest && guest.st})`);
      await A.p.waitForTimeout(6000);
      const ghosts = await B.p.evaluate(() => { const mp = window.__game.mp; return (mp.list() || []).map((x) => ({ name: x.name, map: x.map, car: x.car })); });
      console.log('      guest sees', JSON.stringify(ghosts));
      await shot(B.p, 'qa_mp_guest'); await shot(A.p, 'qa_mp_host');
      await A.p.evaluate(() => window.__game.mp.leave()); await B.p.evaluate(() => window.__game.mp.leave());
    }
    console.log('ERRORS', A.log.err.length + B.log.err.length); [...A.log.err, ...B.log.err].slice(0, 12).forEach((e) => console.log('  ', e));
  }
} finally { await b.close(); }
console.log(fails ? `QA ${part}: ${fails} FAILED` : `QA ${part}: all passed`);
