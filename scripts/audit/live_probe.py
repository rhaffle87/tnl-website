"""Read-only HTTP and operational evidence; never authenticate or print PII/secrets."""

import argparse
import json
import re
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

import requests

HEADERS = (
    "content-type", "cache-control", "content-encoding", "content-security-policy",
    "strict-transport-security", "x-frame-options", "x-content-type-options",
    "referrer-policy", "permissions-policy", "access-control-allow-origin", "vary",
)
PATHS = (
    "/", "/activity/events/item", "/privacy", "/admin/login", "/robots.txt", "/sitemap.xml",
    "/api/health", "/api/public/settings", "/api/public/events", "/api/public/members",
    "/api/public/stats", "/api/admin/users", "/api/admin/settings", "/api/admin/registrations",
    "/api/auth/me", "/api/media-files/uploads/audit-nonexistent-file.pdf", "/.env", "/.git/config",
    "/assets/events/portal-network.svg", "/sw.js",
)


def probe(origin: str) -> list[dict]:
    rows = []
    with requests.Session() as session:
        session.headers.update({"User-Agent": "TNL-ReadOnly-Audit/2026-12-02"})
        for path in PATHS:
            start = time.monotonic()
            response = session.get(origin + path, timeout=20, allow_redirects=False,
                                   headers={"Origin": "https://audit-untrusted.invalid"})
            row = {
                "path": path, "status": response.status_code,
                "elapsed_ms": round((time.monotonic() - start) * 1000),
                "decoded_bytes": len(response.content),
                "headers": {h: response.headers[h] for h in HEADERS if h in response.headers},
            }
            if path.startswith("/api/public/"):
                payload = response.json()
                items = payload if isinstance(payload, list) else [payload]
                prohibited = {"password_hash", "totp_secret", "invite_token", "whatsapp_group_url", "draft", "revisions"}
                # Names/values are never written; only disallowed field names.
                row["private_keys_at_top_level"] = sorted(set().union(
                    *(set(item) & prohibited for item in items if isinstance(item, dict))))
                row["records"] = len(items)
            rows.append(row)
    return rows


def remote_checks() -> dict:
    evidence = {}
    for host, kind in (("100.111.32.102", "db"), ("100.65.129.8", "media")):
        service = "tnl-backup-db" if kind == "db" else "tnl-backup-media"
        file = "/var/backups/tnl/db/latest.archive.gz" if kind == "db" else "/var/backups/tnl/media/latest.tar.gz"
        # No shell interpolation from HTTP/user input. Commands are constant and read-only.
        commands = {
            "backup_size": f"stat -Lc %s {file}",
            "backup_mtime": f"stat -Lc %Y {file}",
            "service": f"systemctl show {service}.service -p Result -p ExecMainStatus",
            "timer": f"systemctl is-active {service}.timer",
        }
        evidence[kind] = {}
        for key, command in commands.items():
            result = subprocess.run(["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", f"root@{host}", command],
                                    capture_output=True, text=True, timeout=20, check=False)
            evidence[kind][key] = result.stdout.strip() if result.returncode == 0 else "unavailable"
        logs = subprocess.run(["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", f"root@{host}",
                               f"journalctl -u {service}.service -n 80 --no-pager -o cat"],
                              capture_output=True, text=True, timeout=20, check=False)
        # Classify only. Raw logs can contain connection strings; never store them.
        evidence[kind]["log_signals"] = {label: bool(re.search(pattern, logs.stdout, re.I)) for label, pattern in {
            "authorization_failure": "unauthorized|authentication failed|requires authentication",
            "connection_failure": "connection refused|server selection.*timeout",
            "success_marker": "SUCCESS|finished cleanly",
        }.items()}
    return evidence


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="https://labtnl.site")
    parser.add_argument("--ssh", action="store_true")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    parts = urlsplit(args.origin)
    if parts.scheme not in ("http", "https") or not parts.netloc or parts.path not in ("", "/"):
        parser.error("origin must be an HTTP(S) origin without a path")
    result = {"at": datetime.now(timezone.utc).isoformat(), "http": probe(args.origin.rstrip("/"))}
    if args.ssh:
        result["operations"] = remote_checks()
    args.output.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps({"http": [{"path": r["path"], "status": r["status"], "ms": r["elapsed_ms"],
                                "bytes": r["decoded_bytes"], "private_keys": r.get("private_keys_at_top_level", [])}
                               for r in result["http"]], "operations": result.get("operations")}, indent=2))


if __name__ == "__main__":
    main()
