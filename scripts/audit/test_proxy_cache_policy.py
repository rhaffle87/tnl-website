"""Exercise cache-map decisions from deploy templates with representative URLs."""

import re
import shlex
from pathlib import Path

import pytest

DEPLOY = Path(__file__).resolve().parents[1] / "deploy"


def cache_control(source: str, uri: str) -> str:
    # Robots and other independent maps must not change cache defaults or regexes.
    maps = re.findall(
        r"^map \$request_uri \$tnl(?:_seo)?_cache_control \{\n(.*?)^\}",
        source,
        re.MULTILINE | re.DOTALL,
    )
    assert len(maps) == 1, "Expected exactly one cache-control map"
    default = ""
    exact: dict[str, str] = {}
    regexes: list[tuple[str, str]] = []
    for line in maps[0].splitlines():
        fields = [token.strip('"') for token in shlex.split(line.strip().rstrip(";"), posix=False)]
        if len(fields) != 2:
            continue
        key, value = fields
        if key == "default":
            default = value
        elif key.startswith("~"):
            regexes.append((key, value))
        else:
            exact[key] = value
    if uri in exact:
        return exact[uri]
    for key, value in regexes:
        flags = re.I if key.startswith("~*") else 0
        if re.search(key.removeprefix("~*").removeprefix("~"), uri, flags):
            return value
    return default


@pytest.mark.parametrize("name", ["nginx-ct103.conf", "tnl-frontend-nginx.conf"])
@pytest.mark.parametrize(("uri", "expected"), [
    ("/assets/index-AB12cd34.js", "public, max-age=31536000, immutable"),
    ("/assets/font-latin-AB12cd34.woff2", "public, max-age=31536000, immutable"),
    ("/assets/events/portal-network.svg", "public, max-age=3600, must-revalidate"),
    ("/assets/brand/tnl-logo-white.png", "public, max-age=3600, must-revalidate"),
    ("/api/auth/me", "no-store"),
    ("/api/media-files/illustrative/hero-network-rack.jpg", ""),
    ("/admin/login", "no-store"),
    ("/news?preview=1", "no-store"),
    ("/index.html", "no-cache"),
    ("/theme-bootstrap.js", "public, max-age=3600"),
])
def test_hashed_assets_are_immutable_but_editable_artwork_and_private_data_are_not(name, uri, expected):
    source = (DEPLOY / name).read_text(encoding="utf-8")
    assert cache_control(source.split("server {", 1)[0], uri) == expected


def test_cloudflared_tunnel_does_not_expose_grafana_publicly():
    tunnel_cfg = (Path(__file__).resolve().parents[1] / "tunnel" / "cloudflared-config.yml").read_text(encoding="utf-8")
    active_lines = [line for line in tunnel_cfg.splitlines() if not line.lstrip().startswith("#")]
    active_text = "\n".join(active_lines)
    assert "grafana.labtnl.site" not in active_text
    assert ":3000" not in active_text


@pytest.mark.parametrize("name", ["nginx-ct102.conf", "nginx-ct103.conf", "tnl-frontend-nginx.conf"])
def test_proxy_upload_locations_avoid_trailing_slash_redirects(name):
    source = (DEPLOY / name).read_text(encoding="utf-8")
    assert "location ^~ /api/admin/lab-photos {" in source
    assert "location ^~ /api/admin/lab-photos/ {" not in source
    assert "location ^~ /api/registrations {" in source
    assert "location ^~ /api/registrations/ {" not in source
