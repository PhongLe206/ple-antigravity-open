"""Serve only explicitly selected local Markdown files on a loopback address."""
import argparse
from html import escape
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
if __package__:
    from .workspace import reader
else:
    from workspace import reader


def page(files,route):
    if route not in ["/"+str(i) for i in range(len(files))]+["/"]:
        return None
    number=int(route[1:] or 0)
    path=files[number]
    links="".join(f'<li><a href="/{i}">{escape(f.stem)}</a></li>' for i,f in enumerate(files))
    controls=" ".join(f'<a href="/{i}">{name}</a>' for i,name in [(number-1,"Previous"),(number+1,"Next")] if 0<=i<len(files))
    return reader(path.read_text(encoding="utf-8-sig")).replace("<nav>","<nav>"+controls+"<ul>"+links+"</ul>",1)


def serve(files,port):
    if not files or any(f.suffix.lower() not in {".md",".mdx"} or f.is_symlink() or not f.is_file() for f in files):
        raise ValueError("List regular Markdown files only")

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.headers.get("Host")!=f"127.0.0.1:{self.server.server_port}":
                return self.send_error(403)
            body=page(files,urlsplit(self.path).path)
            if body is None:
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type","text/html; charset=utf-8")
            self.send_header("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'")
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            self.wfile.write(body.encode())

    with ThreadingHTTPServer(("127.0.0.1",port),Handler) as server:
        print("http://127.0.0.1:"+str(server.server_port),flush=True)
        server.serve_forever()


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files",type=Path,nargs="+")
    parser.add_argument("--port",type=int,default=0)
    args=parser.parse_args()
    serve(args.files,args.port)
