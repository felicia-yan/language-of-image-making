#!/usr/bin/env python3
"""Static file server for local preview.

Identical to `python3 -m http.server` except that every response carries
Cache-Control: no-store. Without it the browser holds on to the last copy
of a stylesheet or a scene script and an edit silently does nothing.

    python3 tools/serve.py [port]
"""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main():
    port = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PORT", 8777))
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    handler = partial(NoCacheHandler, directory=root)
    print("serving %s on http://localhost:%d" % (root, port), flush=True)
    ThreadingHTTPServer(("", port), handler).serve_forever()


if __name__ == "__main__":
    main()
