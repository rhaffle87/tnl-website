#!/usr/bin/env python3
"""Read-only Tailscale-only HTTP viewer for CT 117 Graphify artifacts."""
from __future__ import annotations

import argparse
import html
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


ALLOWED_STATIC: dict[str, tuple[str, str]] = {
    "/graph.html": ("graph.html", "text/html; charset=utf-8"),
    "/GRAPH_REPORT.md": ("GRAPH_REPORT.md", "text/markdown; charset=utf-8"),
}

INDEX_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TNL Graphify (CT 117 — Tailscale Only)</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.55; color: #18221e; background: #f6f8f7; }}
    .card {{ background: #fff; border: 1px solid #d7e0dc; border-radius: 12px; padding: 1.25rem 1.5rem; margin-top: 1rem; }}
    a {{ color: #0f6b4f; font-weight: 600; text-decoration: none; }}
    a:hover {{ text-decoration: underline; }}
    code {{ background: #ebf0ed; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.92em; }}
    .meta {{ color: #4f6058; font-size: 0.9rem; }}
  </style>
</head>
<body>
  <h1>TNL Graphify — CT 117</h1>
  <p class="meta">Internal Tailscale-only AST knowledge graph for <code>rhaffle87/tnl-website</code>.</p>
  <div class="card">
    <p><strong>Commit:</strong> <code>{commit}</code></p>
    <p><strong>Nodes / Edges / Communities:</strong> {nodes} / {edges} / {communities}</p>
    <p><strong>Updated:</strong> <code>{updated_at}</code></p>
  </div>
  <div class="card">
    <ul>
      <li><a href="/graph.html">Interactive Graph Viewer (graph.html)</a></li>
      <li><a href="/GRAPH_REPORT.md">Architecture Report (GRAPH_REPORT.md)</a></li>
      <li><a href="/healthz">Health JSON (/healthz)</a></li>
    </ul>
    <p class="meta">MCP endpoint: <code>http://{host}:8080/mcp</code> (requires Bearer token from <code>/etc/tnl/graphify.env</code>).</p>
  </div>
</body>
</html>
"""


def _read_status(data_dir: Path) -> dict[str, Any]:
    status_path = data_dir / "status.json"
    if not status_path.is_file():
        return {"ok": False, "reason": "status.json missing"}
    try:
        payload = json.loads(status_path.read_text(encoding="utf-8"))
        if not isinstance(payload, dict):
            return {"ok": False, "reason": "invalid status.json"}
        graph_ok = (data_dir / "graph.json").is_file()
        return {**payload, "ok": bool(payload.get("ok")) and graph_ok}
    except (OSError, json.JSONDecodeError) as exc:
        return {"ok": False, "reason": str(exc)}


def _make_handler(data_dir: Path, display_host: str) -> type[BaseHTTPRequestHandler]:
    class GraphifyViewerHandler(BaseHTTPRequestHandler):
        server_version = "tnl-graphify-viewer/1.0"

        def _send_bytes(self, status: int, content_type: str, body: bytes) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "SAMEORIGIN")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _handle(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path

            if path == "/healthz":
                status = _read_status(data_dir)
                code = 200 if status.get("ok") else 503
                self._send_bytes(code, "application/json; charset=utf-8", json.dumps(status).encode("utf-8"))
                return

            if path in ("/", "/index.html"):
                status = _read_status(data_dir)
                body = INDEX_HTML.format(
                    commit=html.escape(str(status.get("commit", "unknown"))),
                    nodes=html.escape(str(status.get("nodes", 0))),
                    edges=html.escape(str(status.get("edges", 0))),
                    communities=html.escape(str(status.get("communities", 0))),
                    updated_at=html.escape(str(status.get("updated_at", "unknown"))),
                    host=html.escape(display_host),
                ).encode("utf-8")
                self._send_bytes(200, "text/html; charset=utf-8", body)
                return

            entry = ALLOWED_STATIC.get(path)
            if entry is None:
                self._send_bytes(404, "text/plain; charset=utf-8", b"Not found\n")
                return

            filename, content_type = entry
            target = (data_dir / filename).resolve()
            if target.parent != data_dir.resolve() or not target.is_file():
                self._send_bytes(404, "text/plain; charset=utf-8", b"Artifact not built yet\n")
                return

            self._send_bytes(200, content_type, target.read_bytes())

        def do_GET(self) -> None:  # noqa: N802
            self._handle()

        def do_HEAD(self) -> None:  # noqa: N802
            self._handle()

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

    return GraphifyViewerHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve Graphify read-only viewer and health endpoint.")
    parser.add_argument("--data-dir", default="/var/lib/graphify/data")
    parser.add_argument("--host", default=os.environ.get("GRAPHIFY_VIEWER_HOST", "100.114.215.48"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("GRAPHIFY_VIEWER_PORT", "8081")))
    args = parser.parse_args()

    data_dir = Path(args.data_dir).resolve()
    handler = _make_handler(data_dir, args.host)
    server = ThreadingHTTPServer((args.host, args.port), handler)
    server.serve_forever()


if __name__ == "__main__":
    main()
