"""Optional real proxy regression: TNL_TEST_NGINX points at a local Nginx binary."""

import os
from pathlib import Path
import shutil
import socket
import subprocess
import threading
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi import FastAPI
import httpx
import pytest
import uvicorn

from routers import seo


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def test_initial_html_through_real_nginx(tmp_path, monkeypatch):
    executable = os.environ.get("TNL_TEST_NGINX") or shutil.which("nginx")
    if not executable:
        pytest.skip("Set TNL_TEST_NGINX to run the real local proxy regression")

    post = {
        "slug": "network & research",
        "title": "Published research",
        "status": "published",
    }

    async def published_post(query):
        assert query["status"] == "published"
        return post if query["slug"] == post["slug"] else None

    monkeypatch.setattr(
        seo, "db", SimpleNamespace(posts=SimpleNamespace(find_one=published_post))
    )
    monkeypatch.setattr(
        seo, "get_settings", AsyncMock(return_value={"language_default": "en"})
    )
    monkeypatch.setattr(
        seo,
        "get_base_index_html",
        lambda: '<!doctype html><html lang="id"><head>'
        '<title>Old title</title></head><body><div id="root"></div></body></html>',
    )
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")
    app = FastAPI()
    app.include_router(seo.router, prefix="/api")
    backend_port, proxy_port = free_port(), free_port()
    server = uvicorn.Server(
        uvicorn.Config(
            app, host="127.0.0.1", port=backend_port, lifespan="off", log_level="error"
        )
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    config = (
        Path(__file__).resolve().parents[2] / "scripts/deploy/tnl-frontend-nginx.conf"
    ).read_text(encoding="utf-8")
    config = config.replace("listen 3000;", f"listen 127.0.0.1:{proxy_port};")
    config = config.replace("127.0.0.1:8001", f"127.0.0.1:{backend_port}")
    config = config.replace(
        "/opt/tnl/frontend/dist", '"' + (tmp_path / "www").as_posix() + '"'
    )
    (tmp_path / "logs").mkdir()
    (tmp_path / "temp").mkdir()
    (tmp_path / "www").mkdir()
    (tmp_path / "www/index.html").write_text('<!doctype html><html><head><title>TNL</title></head><body><div id="root"></div></body></html>', encoding="utf-8")
    config_path = tmp_path / "nginx.conf"
    config_path.write_text(
        "daemon off;\nerror_log logs/error.log;\npid nginx.pid;\nevents {}\n"
        "http {\naccess_log off;\n" + config + "\n}\n",
        encoding="utf-8",
    )
    command = [
        str(executable),
        "-p",
        tmp_path.as_posix() + "/",
        "-e",
        (tmp_path / "logs/error.log").as_posix(),
        "-c",
        config_path.as_posix(),
    ]
    proxy = None
    try:
        validation = subprocess.run(command + ["-t"], capture_output=True, timeout=15)
        assert validation.returncode == 0, validation.stderr.decode(errors="replace")
        proxy = subprocess.Popen(
            command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        deadline = time.monotonic() + 15
        with httpx.Client(
            base_url=f"http://127.0.0.1:{proxy_port}", timeout=2, trust_env=False
        ) as client:
            while True:
                try:
                    if server.started and client.get("/").status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                assert time.monotonic() < deadline, (
                    "Local proxy or isolated backend failed to start"
                )
                time.sleep(0.05)

            for path in [
                "/?preview=private-token",
                "/member?preview=",
                "/news/network%20%26%20research?preview=private-token",
            ]:
                response = client.get(path)
                assert response.status_code == 200
                assert (
                    response.headers["x-robots-tag"] == "noindex, nofollow, noarchive"
                )
                assert (
                    'name="robots" content="noindex, nofollow, noarchive"'
                    in response.text
                )
                assert "private-token" not in response.text
                assert "data-tnl-jsonld" not in response.text
                assert "no-store" in response.headers["cache-control"]
                assert response.headers["x-content-type-options"] == "nosniff"

            response = client.get(
                "/news/network%20%26%20research?utm_source=test",
                headers={"X-Original-URI": "/fake?preview=forged"},
            )
            assert response.status_code == 200
            assert response.headers["x-robots-tag"] == "index, follow"
            assert (
                'href="https://labtnl.site/news/network%20%26%20research"'
                in response.text
            )
            assert "Published research" in response.text

            response = client.get("/news/unpublished")
            assert response.status_code == 404
            assert response.headers["x-robots-tag"] == "noindex, follow"
            assert "Published research" not in response.text
            response = client.head("/news/unpublished")
            assert response.status_code == 404
            assert response.headers["x-robots-tag"] == "noindex, follow"
            assert not response.content
            response = client.get("/admin/login")
            assert response.status_code == 200
            assert response.headers["x-robots-tag"] == "noindex, nofollow, noarchive"
            assert 'id="root"' in response.text
            assert response.headers["x-content-type-options"] == "nosniff"
            assert "script-src 'self'" in response.headers["content-security-policy"]
            assert "no-store" in response.headers["cache-control"]
    finally:
        if proxy:
            subprocess.run(
                command + ["-s", "quit"], capture_output=True, timeout=10, check=False
            )
            try:
                proxy.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proxy.terminate()
                proxy.wait(timeout=5)
        server.should_exit = True
        thread.join(timeout=10)
