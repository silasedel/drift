"""Tiny local receiver for dev/engine_eval.js: POST http://localhost:5199/<name>.wav stores the body in DIR.
   python3 tools/audio/wav_sink.py DIR"""
import http.server, os, sys
D = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def _cors(self): self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS'); self.send_header('Access-Control-Allow-Headers', '*')
    def do_OPTIONS(self): self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        name = os.path.basename(self.path.split('?')[0]) or 'x.wav'
        n = int(self.headers.get('Content-Length', 0)); open(os.path.join(D, name), 'wb').write(self.rfile.read(n))
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
http.server.HTTPServer(('127.0.0.1', 5199), H).serve_forever()
