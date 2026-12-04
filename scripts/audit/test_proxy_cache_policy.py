"""Exercise cache-map decisions from deploy templates with representative URLs."""

import re
import shlex
from pathlib import Path

import pytest

DEPLOY = Path(__file__).resolve().parents[1] / "deploy"


def cache_control(source: str, uri: str) -> str:
    # Robots and other independent maps must not change cache defaults or regexes.
    maps = re.findall(
        r"^map \$uri \$tnl(?:_seo)?_cache_control \{\n(.*?)^\}",
        source,
        re.MULTILINE | re.DOTALL,
    )
    assert len(maps) == 1, "Expected exactly one cache-control map"
    default = ""
    for line in maps[0].splitlines():
        fields = shlex.split(line.strip().rstrip(";"))
        if len(fields) != 2:
            continue
        key, value = fields
        if key == "default":
            default = value
        elif key.startswith("~"):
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
    ("/index.html", "no-cache, no-store, must-revalidate"),
    ("/theme-bootstrap.js", "no-cache, no-store, must-revalidate"),
])
def test_hashed_assets_are_immutable_but_editable_artwork_and_private_data_are_not(name, uri, expected):
    source = (DEPLOY / name).read_text(encoding="utf-8")
    assert cache_control(source.split("server {", 1)[0], uri) == expected
