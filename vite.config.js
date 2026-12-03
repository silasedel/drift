import { defineConfig } from 'vite';
import { attachRelay, infoMiddleware } from './server/relay.js';
import fs from 'node:fs';
import path from 'node:path';

// Dev plugin: phone-controller relay + /api/info on the Vite dev server.
const driftlineRelay = () => ({
  name: 'driftline-relay',
  configureServer(server) {
    server.middlewares.use(infoMiddleware(() => ({ httpPort: server.config.server.port, httpsPort: null, dev: true })));
    if (server.httpServer) attachRelay([server.httpServer]);
    // dev-only: POST /__shot?name=foo with a data-URL body saves dev/shots/foo.jpg (lets tooling review frames
    // when the page is not on screen)
    server.middlewares.use('/__shot', (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (req.method === 'OPTIONS') { res.end(); return; }
      if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
      const name = (new URL(req.url, 'http://x').searchParams.get('name') || 'shot').replace(/[^a-z0-9_-]/gi, '');
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const b64 = Buffer.concat(chunks).toString('utf8').replace(/^data:image\/\w+;base64,/, '');
          const dir = path.resolve('dev/shots'); fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(b64, 'base64'));
          res.end('ok');
        } catch (e) { res.statusCode = 500; res.end(String(e)); }
      });
    });
  },
});

export default defineConfig({
  base: './',
  plugins: [driftlineRelay()],
  // hmr off: several tools drive this page at once; a file save must not reload a running test (reload by hand)
  server: { host: true, port: 5173, hmr: false },
  build: { target: 'es2020', chunkSizeWarningLimit: 4000, assetsInlineLimit: 100000, rollupOptions: { input: { index: 'index.html', flight: 'flight.html' } } },
});
