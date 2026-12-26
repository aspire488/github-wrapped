# Saves files the film page sends from the local browser into launch/out. Local use only.
import http.server, os, re, sys
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
ORIGIN = 'http://127.0.0.1:4176'
class H(http.server.BaseHTTPRequestHandler):
    def cors(self, code):
        self.send_response(code); self.send_header('Access-Control-Allow-Origin', ORIGIN); self.send_header('Access-Control-Allow-Methods', 'PUT'); self.send_header('Access-Control-Allow-Headers', 'content-type'); self.end_headers()
    def do_OPTIONS(self): self.cors(204)
    def do_PUT(self):
        n = os.path.basename(self.path)
        if self.headers.get('Origin') != ORIGIN or not re.fullmatch(r'[\w.-]+\.(json|png|jpg|mp4|wav)', n): return self.cors(403)
        open(os.path.join(OUT, n), 'wb').write(self.rfile.read(int(self.headers['Content-Length']))); self.cors(200)
http.server.HTTPServer(('127.0.0.1', 4177), H).serve_forever()
