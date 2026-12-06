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
// [uiv2] career.js ECONOMY_ON: false = no money (every car owned, parts / paint free): the checks follow the flag
const econ = (p) => p.evaluate(async () => (await import('/src/drift/career.js')).ECONOMY_ON);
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
    const ECON = await econ(p);
    const st0 = await p.evaluate(() => ({ money: window.__game.career.money, car: window.__game.save.car, mode: window.__game.career.mode, chips: document.querySelectorAll('.fm-money').length, first: window.__game.cars()[0].id, owned: window.__game.cars().every((c) => c.owned) }));
    if (ECON) ok(st0.money === 2500 && st0.car === 's13' && st0.mode === 'career', `fresh career: $${st0.money}, ${st0.car}, ${st0.mode}`);
    else ok(st0.car === 's13' && st0.mode === 'creative' && st0.chips === 0 && st0.owned, `no money: starts in ${st0.car}, mode ${st0.mode}, ${st0.chips} money chips, every car owned ${st0.owned}`);
    ok(st0.first === 's13', `the starter leads the car list (${st0.first})`);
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
      const want = !ECON || id === 'pg' ? 0 : id === 'vine' ? 1800 + 450 : id === 'highland' ? 2250 + 560 : 200 + 450 + 800 + 1300;
      console.log(`      ${id}: pay ${JSON.stringify(r.pay && r.pay.lines)} total ${r.pay ? r.pay.total : null}, money ${m0} -> ${r.money}, best ${JSON.stringify(r.best)}, next ${r.next}`);
      ok((r.pay ? r.pay.total || 0 : 0) === want && r.money - m0 === want, `${id}: earns $${want} (got ${r.pay ? r.pay.total : 0}, balance +${r.money - m0})`);
      ok(id === 'pg' || !ECON ? !r.earn : /EARNINGS/.test(r.earn), `${id}: ${id === 'pg' ? 'no card (practice)' : ECON ? 'earnings card' : 'no money, no REP / level card'}: ${(r.earn || '').replace(/\s+/g, ' ').slice(0, 60)}`);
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
    if (ECON) ok(saved.career && saved.career.money === (await p.evaluate(() => window.__game.career.money)), `save: money persisted ($${saved.career && saved.career.money})`);
    else ok(saved.freeMerged === 1 && saved.starterV2 === 1, `save: no-money merge flags (freeMerged ${saved.freeMerged}, starterV2 ${saved.starterV2})`);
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
    const ECON = await econ(p);
    const prim = await p.evaluate(() => (document.querySelector(".fg-acts .fm-b.primary") || {}).textContent); console.log("      garage primary:", prim);
    if (ECON) {
      // buy through the real button and modal
      await p.click('.fg-acts .fm-b.primary'); await p.waitForTimeout(600); await shot(p, 'qa_buy_modal');
      await p.click('.fm-modal .fm-actions .fm-b.primary'); await p.waitForTimeout(800);
      const owned = await p.evaluate(() => ({ own: window.__game.career.ownsCareer('ae86'), money: window.__game.career.money }));
      ok(owned.own && owned.money === 60000 - 26000, `buy: AE86 owned, $${owned.money} left`);
    } else {
      const ui = await p.evaluate(() => ({ own: window.__game.career.owns('ae86'), sale: !!document.querySelector('.fg-sale'), chip: !!document.querySelector('.fm-money'), forsale: !!document.querySelector('.fm-garage.forsale') }));
      ok(ui.own && !/BUY/.test(prim || '') && !ui.sale && !ui.chip && !ui.forsale, `no money: AE86 owned, no BUY / price plate / money chip (${JSON.stringify(ui)})`);
    }
    // mods through the shop: open it, buy a part with its card + modal, preview a sound
    await p.click('.fg-shopb'); await p.waitForTimeout(2500);
    // [modshop] the v2 shop: rows of tiered steps; the first unlocked step of the first row is fitted by its tile
    const card = await p.$('.ms-opt[data-nav]:not(.stock):not(.on):not(.lock)'); const name = await card.evaluate((x) => x.querySelector('.tx b').textContent);
    await card.click(); await p.waitForTimeout(1500);
    ok(!(await p.evaluate(() => /\$/.test((document.querySelector('.ms-shop') || {}).textContent || ''))), 'no money: no prices in the mod shop');
    const fitted = await p.evaluate(() => window.__game.career.installed('ae86'));
    ok(Object.keys(fitted).length >= 1 && (await p.evaluate(() => !!document.querySelector('.ms-opt.on:not(.stock)'))), `shop: fitted the step "${name}" -> ${JSON.stringify(fitted)}`);
    // [modshop] no levels, no class, no helper lines: nothing locked, no LEVEL / CLASS / REP text, no option sub-lines
    const clean = await p.evaluate(() => { const t = (document.querySelector('.ms-shop') || {}).textContent || ''; return { lock: document.querySelectorAll('.ms-opt.lock').length, words: (t.match(/LEVEL \d|CLASS|REP\b|No visible change|Rest on/gi) || []).join(','), subs: document.querySelectorAll('.ms-opt .tx span').length }; });
    ok(!clean.lock && !clean.words && !clean.subs, `no locks / class / level / hint text in the shop: ${JSON.stringify(clean)}`);
    // LOOKS: resting on a wing previews it on the car and frames the rear
    const look = await p.evaluate(async () => { const g = window.__game, M = g.menus; document.querySelector('.ms-tab[data-tab="looks"]').click(); await new Promise((r) => setTimeout(r, 300));
      document.querySelector('.ms-row[data-row="wing"]').click(); await new Promise((r) => setTimeout(r, 300));
      const o = [...document.querySelectorAll('.ms-opt')].find((x) => x.dataset.opt === 'street'); if (!o) return { none: true }; M.setFocus(o, false); await new Promise((r) => setTimeout(r, 300));
      return { parts: ((g.model.userData || {})._modParts || []).map((x) => x.name), focus: g.cam.focus }; });
    ok(look.none || (look.parts.includes('mod_wing') && look.focus === 'rear'), `looks preview: ${JSON.stringify(look)}`);
    await p.evaluate(() => { document.querySelector('.ms-tab[data-tab="perf"]').click(); });
    await p.evaluate(() => { const g = window.__game, C = g.career, c = g.carOf('ae86'); for (const id of ['catback', 'turboS', 'coilS', 'gtwing', 'rBronze', 'lip']) { C.buyPart('ae86', id); C.install('ae86', id, c._info); } g.modsChanged('ae86'); g.menus.render(); });
    await p.waitForTimeout(2500);
    const nMods = await p.evaluate(() => Object.keys(window.__game.career.installed('ae86')).length);   // (the SR20 swap makes the turbo kit unfit: it comes off)
    const play = await p.$('.ms-hear'); if (play) { await play.click(); await p.waitForTimeout(400); }
    const rev = await p.evaluate(() => !!window.__game._rev); ok(!!play && rev, 'shop: the HEAR button starts the sound preview (muted)');
    await p.waitForTimeout(3800); ok(!(await p.evaluate(() => !!window.__game._rev)), 'shop: the preview ends and the car voice is restored');
    // [modshop] the EXHAUST row: each choice's HEAR plays its exhaust level (career.js exhaustOf), fitting one plays it too
    const exh = await p.evaluate(async () => { const out = {}; document.querySelector('.ms-row[data-row="exhaust"]').click(); await new Promise((r) => setTimeout(r, 400));
      for (const [opt, want] of [['x1', 'catback'], ['x2', 'ti'], ['x3', 'straight']]) { const el = document.querySelector(`.ms-opt[data-opt="${opt}"]`); if (!el) { out[want] = 'missing'; continue; } const hb = el.querySelector('.ms-hear'); window.__game._revMod = null; hb && hb.click(); await new Promise((r) => setTimeout(r, 200)); out[want] = (window.__game._revMod || {}).exhaust || 'stock'; }
      const el = document.querySelector('.ms-opt[data-opt="x3"]'); window.__game._revMod = null; el.click(); await new Promise((r) => setTimeout(r, 300)); out.fitted = (window.__game._revMod || {}).exhaust || 'none'; out.inst = window.__game.career.installed('ae86').exhaust;
      return out; });
    ok(exh.catback === 'catback' && exh.ti === 'ti' && exh.straight === 'straight' && exh.fitted === 'straight' && exh.inst === 'straight', `shop: the exhaust previews play their own sound level: ${JSON.stringify(exh)}`);
    await p.waitForTimeout(3800);
    await shot(p, 'qa_shop');
    // paint through the paint shop
    await p.evaluate(async () => { const M = window.__game.menus; M.back(); const m = await import('/src/drift/ui/shop.js'); M.push(() => m.paintShopPage(M)); }); await p.waitForTimeout(2000);
    // [modshop] a click on a swatch sets the paint and sprays it on (the coat's sweep runs ~1 s); no hover preview, no APPLY
    const sweep = await p.evaluate(async () => { const sw = [...document.querySelectorAll('.ps-sw')].find((x) => x._hex === '#1c4ea0'); sw.click(); await new Promise((r) => setTimeout(r, 300));
      const m = (window.__game.model.paintMaterials || [])[0], on = !!(m && m.userData.sweep && m.userData.sweep.uSweep.value.z > 0.5); const f = [...document.querySelectorAll('.ps-fin button')].find((x) => x._f === 'pearl'); f.click(); return on; });
    ok(sweep, 'paint: a click sprays the new color on (the sweep is running)');
    await p.waitForTimeout(500); const apply = await p.$('.ps-foot .fm-b:not([style*="none"])'); if (apply) { await apply.click(); await p.waitForTimeout(500); const modal = await p.$('.fm-modal .fm-b.primary'); if (modal) await modal.click(); } await p.waitForTimeout(1500);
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
    const after = await p.evaluate(() => ({ car: window.__game.save.car, mods: Object.keys(window.__game.career.installed('ae86')).length, owned: window.__game.career.owns('ae86') }));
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
