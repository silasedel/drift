// Headless, muted render of every car's engine (dev/engine_eval.js) → WAVs + features JSON. Needs the dev server.
//   node dev/engine_eval_run.cjs OUTDIR [id,id,...]
const path = require('path'), fs = require('fs');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/homebrew/lib/node_modules/playwright'); }
(async () => {
  const out = process.argv[2], only = process.argv[3] ? process.argv[3].split(',') : null;
  fs.mkdirSync(out, { recursive: true });
  const browser = await pw.chromium.launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.goto('http://localhost:5181/package.json');
  const ids = only || await page.evaluate(async () => (await (await fetch('/drift/cars/manifest.json')).json()).cars.map((c) => c.id));
  const all = {};
  for (const id of ids) {
    const r = await page.evaluate(async (id) => {
      const m = await import('/dev/engine_eval.js?v=' + Date.now());
      const list = (await (await fetch('/drift/cars/manifest.json')).json()).cars, c = list.find((q) => q.id === id), sp = c.spec || {};
      const car = { id, engine: sp.engine, cylinders: sp.cylinders, idle: sp.idle, redline: sp.redline, turbo: sp.turbo, resembles: c.resembles, name: c.name };
      const rr = await m.render(car), f = m.features(rr.x, car); f.smp = rr.smp; f.bands = rr.bands;
      const b = new Uint8Array(await m.wav(rr.x).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
      return { f, wav: btoa(s) };
    }, id);
    fs.writeFileSync(path.join(out, id + '.wav'), Buffer.from(r.wav, 'base64'));
    all[id] = r.f; process.stdout.write(id + ' ');
  }
  fs.writeFileSync(path.join(out, 'features.json'), JSON.stringify(all));
  await browser.close(); console.log('\ndone');
})().catch((e) => { console.error(e); process.exit(1); });
