import http.server,functools,os,re
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.task':'application/octet-stream','.webmanifest':'application/manifest+json'}
    def log_message(self,*a): pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store'); [self.send_header(*[p.strip() for p in l.split(':',1)]) for l in open('./public/_headers').read().split('/ear/*')[0].splitlines()[1:] if l.strip()]; super().end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1',8720),functools.partial(H,directory='./public')).serve_forever()
