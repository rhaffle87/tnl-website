#!/usr/bin/env python3
"""Migrate legacy PNG media assets to WebP (TNL private-cloud lab site).

What it does (per PNG found on the app node's media root):
  1. Download the PNG from CT 103 (app node) over SSH.
  2. Convert it to WebP locally with Pillow (quality 85, method 6).
  3. Upload the .webp next to the original, preserving the relative path.
  4. Rewrite only allowlisted URLs for checksum-verified uploads in public-content
     collections. Refuse concurrent changes instead of replacing whole documents.
  5. Retain PNG originals by default. Optional --archive-originals moves them to a
     private archive only after database verification and operator reference review.

Guardrails (hard exclusions — this script must NEVER touch them):
  * ``uploads/`` directory: private HMAC-signed registrant proofs whose URLs
    were already distributed (Google Sheet); rewriting them breaks the links.
  * ``registrations`` collection: same reason — URLs carry pre-computed HMAC
    signatures tied to the original file names.
  * The archive folder itself lives OUTSIDE the media root, at
    ``/var/backups/tnl/legacy-png-<ts>/`` (mode 700), never inside ``MEDIA_ROOT``.

Safety rails:
  * DRY-RUN by default — pass ``--apply`` to actually touch files and the DB.
  * A fresh authenticated MongoDB dump is validated on CT 116 before any upload
    or archiving, stored as ``/root/tnl-pre-webp-<ts>-<unique>.archive.gz``.
    Requires root-owned mode 0400/0600 ``/etc/tnl/mongodump.yml``.
  * Database reads/writes require a separate root-owned mode 0400/0600 JSON file
    ``/etc/tnl/mongosh-migration.json`` containing the connection ``uri``.
  * Files that fail to convert are reported and skipped; URLs referencing them
    stay untouched (never point at a missing file).

Usage:
    python scripts/ops/migrate-media-to-webp.py            # report only
    python scripts/ops/migrate-media-to-webp.py --apply    # convert + rewrite
    python scripts/ops/migrate-media-to-webp.py --apply --limit 5
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import shlex
import subprocess
import sys
import tempfile
import time
from pathlib import Path, PurePosixPath
from urllib.parse import quote

APP_NODE = "100.65.129.8"      # CT 103 — FastAPI app + /opt/tnl/media
DB_NODE = "100.111.32.102"     # CT 116 — mongod + mongosh
MEDIA_ROOT = "/opt/tnl/media"
# Archives live OUTSIDE the media root so /api/media-files/* can never serve
# them and the daily tnl-backup-media.sh run stays lean.
ARCHIVE_ROOT_TEMPLATE = "/var/backups/tnl/legacy-png-{ts}"
WEBP_QUALITY = 85

# Directories that must NEVER be converted (see docstring guardrails).
SKIP_DIRS = ("uploads",)

# Collections whose string fields may embed /media-files/... URLs.
DB_NAME = "tnl"


def ssh(host: str, command: str, timeout: int = 120) -> str:
    result = subprocess.run(
        ["ssh", f"root@{host}", command],
        capture_output=True, text=True, timeout=timeout, check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"ssh {host} failed ({result.returncode}): {result.stderr.strip()[:400]}")
    return result.stdout


def scp_from(host: str, remote_path: str, local_path: str) -> None:
    result = subprocess.run(
        ["scp", "-q", f"root@{host}:{remote_path}", local_path],
        capture_output=True, text=True, timeout=180, check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"scp from {host} failed: {result.stderr.strip()[:400]}")


def scp_to(host: str, local_path: str, remote_path: str) -> None:
    result = subprocess.run(
        ["scp", "-q", local_path, f"root@{host}:{remote_path}"],
        capture_output=True, text=True, timeout=180, check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"scp to {host} failed: {result.stderr.strip()[:400]}")


def list_pngs() -> list[str]:
    skip_exprs = " ".join(f"! -path '*/{d}/*'" for d in SKIP_DIRS)
    out = ssh(APP_NODE,
              f"find {MEDIA_ROOT} -type f -name '*.png' {skip_exprs} | sort")
    return [line.strip() for line in out.splitlines() if line.strip()]


def assert_uploads_untouched(converted_paths: list[str]) -> None:
    """Guard: refuse to run if any candidate path is inside an excluded dir."""
    offenders = [p for p in converted_paths
                 if any(f"/{d}/" in p for d in SKIP_DIRS)]
    if offenders:
        raise RuntimeError(
            "GUARDRAIL VIOLATION: uploads/ and archive dirs are off-limits, "
            "offenders=" + json.dumps(offenders))


def convert_png_to_webp(png_bytes: bytes) -> bytes:
    from PIL import Image  # Pillow

    img = Image.open(io.BytesIO(png_bytes))
    # Keep alpha where present; drop P-mode palette quirks.
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "transparency" in img.info else "RGB")
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=WEBP_QUALITY, method=6)
    return buf.getvalue()


def remote_dirname(path: str) -> str:
    return str(PurePosixPath(path).parent)


def validate_media_path(path: str) -> str:
    """Return a safe relative PNG path; reject traversal before remote operations."""
    if not isinstance(path, str) or any(ord(char) < 32 or ord(char) == 127 for char in path):
        raise ValueError("Invalid media path")
    if any(char in path for char in ("'", '"', "`", "$", "\\", ":")):
        raise ValueError("Unsafe media path")
    prefix = MEDIA_ROOT + "/"
    if not path.startswith(prefix) or not path.endswith(".png"):
        raise ValueError("Media path must be a PNG within MEDIA_ROOT")
    relative = path[len(prefix):]
    parts = relative.split("/")
    if any(part in ("", ".", "..") or part in SKIP_DIRS for part in parts):
        raise ValueError("Private or non-canonical media path")
    return relative


def db_rewrite_script(verified_paths: list[str], *, count_only: bool = False) -> str:
    """Generate a scoped mongosh operation using protected connection settings."""
    replacements = {}
    for path in verified_paths:
        relative = quote(validate_media_path(path), safe="/")
        for prefix in ("/api/media-files/", "/media-files/"):
            original = prefix + relative
            replacements[original] = original[:-4] + ".webp"
    script = r'''(async function runScopedMigration() {
try {
const fs = require('fs');
const configPath = '/etc/tnl/mongosh-migration.json';
const metadata = fs.lstatSync(configPath);
if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.uid !== 0 ||
    ![0o400, 0o600].includes(metadata.mode & 0o7777)) throw Error('protected configuration required');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
if (typeof config.uri !== 'string' || !/^mongodb(?:\+srv)?:\/\//.test(config.uri)) throw Error('invalid connection configuration');
const connection = await new Mongo(config.uri);
const database = await connection.getDB('tnl');
const replacements = new Map(Object.entries(__REPLACEMENTS__));
const countOnly = __COUNT_ONLY__;
const origin = 'https://labtnl.site';
const collections = ['pages','members','equipment','practicum','events','activities',
                     'posts','publications','settings','media'];
// Match full external URLs too, so their /media-files substring cannot be rewritten.
const tokenPattern = /(?<![A-Za-z0-9_:/.-])(?:https?:\/\/[^\s"'<>()[\]{}]+|\/\/[^\s"'<>()[\]{}]+|\/(?:api\/)?media-files\/[^\s"'<>()[\]{}]+)/g;
let total = 0;
function rewriteString(value) {
  let hits = 0;
  function rewriteToken(token) {
    if (token.startsWith('//')) return token;
    let url;
    try { url = new URL(token, origin); } catch (_) { return token; }
    if (url.origin !== origin || url.username || url.password) return token;
    const replacement = replacements.get(url.pathname);
    if (!replacement) return token;
    hits++;
    return (token.startsWith('https://') ? origin : '') + replacement + url.search + url.hash;
  }
  // A standalone URL may contain unescaped spaces/Unicode in CMS storage.
  if (/^(?:https?:\/\/|\/\/|\/(?:api\/)?media-files\/)/.test(value)) {
    const direct = rewriteToken(value);
    if (hits) return {next:direct, hits};
  }
  const next = value.replace(tokenPattern, rewriteToken);
  return { next, hits };
}
function collect(value, path, changes) {
  if (typeof value === 'string') {
    const result = rewriteString(value);
    if (result.hits) changes.push({path, before:value, after:result.next, hits:result.hits});
    return;
  }
  if (!value || typeof value !== 'object' || value._bsontype) return;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return;
  for (const key of Object.keys(value)) {
    if (key === '_id' || key === '__proto__' || key === 'constructor' || key.includes('.') || key.startsWith('$')) continue;
    collect(value[key], path ? path + '.' + key : key, changes);
  }
}
const available = new Set(await database.getCollectionNames());
for (const name of collections) {
  if (!available.has(name)) continue;
  const cursor = await database.getCollection(name).find({});
  while (await cursor.hasNext()) {
    const doc = await cursor.next();
    const changes = [];
    collect(doc, '', changes);
    if (!changes.length) continue;
    if (!countOnly) {
      const filter = {_id: doc._id}; const updates = {};
      for (const change of changes) {
        filter[change.path] = {$eq: change.before}; updates[change.path] = change.after;
      }
      const result = await database.getCollection(name).updateOne(filter, {$set: updates});
      if (result.matchedCount !== 1) throw Error('concurrent document modification');
    }
    total += changes.reduce((sum, change) => sum + change.hits, 0);
  }
}
print((countOnly ? 'REMAINING=' : 'TOTAL_REWRITTEN=') + total);
} catch (_) {
  // Connection exceptions may include credentials; never print raw exceptions.
  print('[ERROR] MongoDB migration operation failed; originals must be retained.');
  quit(1);
}
})();
'''
    return script.replace("__COUNT_ONLY__", "true" if count_only else "false").replace(
        "__REPLACEMENTS__", json.dumps(replacements, ensure_ascii=True))


def db_count_remaining(selected_paths: list[str]) -> int:
    output = run_db_rewrite(selected_paths, count_only=True).strip()
    match = re.fullmatch(r"REMAINING=([0-9]+)", output)
    if not match:
        raise RuntimeError("Invalid scoped MongoDB count acknowledgment")
    return int(match.group(1))


def run_db_rewrite(verified_paths: list[str], *, count_only: bool = False) -> str:
    # Validate and freeze the allowlist before even creating remote staging.
    script = db_rewrite_script(verified_paths, count_only=count_only)
    if not verified_paths:
        return "REMAINING=0" if count_only else "TOTAL_REWRITTEN=0"
    # Both staging locations must be private and unique. A predictable filename
    # in a shared temp directory can follow another user's pre-created symlink.
    remote_dir = ssh(DB_NODE, "mktemp -d -t tnl-webp-rewrite.XXXXXXXX").strip()
    # This pattern validates mktemp output; it does not create a predictable file.
    if not re.fullmatch(r"/tmp/tnl-webp-rewrite\.[A-Za-z0-9]{8}", remote_dir):  # nosec B108
        raise RuntimeError("Unexpected remote temporary directory; refusing rewrite")
    remote_script = f"{remote_dir}/rewrite.js"
    try:
        with tempfile.TemporaryDirectory(prefix="tnl-webp-rewrite-") as directory:
            local_script = Path(directory) / "rewrite.js"
            local_script.write_text(script, encoding="utf-8", newline="\n")
            scp_to(DB_NODE, str(local_script), remote_script)
        output = ssh(DB_NODE, f"mongosh --nodb --norc --quiet --file {shlex.quote(remote_script)}", timeout=300).strip()
        marker = "REMAINING" if count_only else "TOTAL_REWRITTEN"
        if not re.fullmatch(rf"{marker}=[0-9]+", output):
            raise RuntimeError("Invalid scoped MongoDB operation acknowledgment")
        return output
    finally:
        ssh(DB_NODE, f"rm -f -- {shlex.quote(remote_script)} && rmdir -- {shlex.quote(remote_dir)}")


def run_pre_migration_backup(timestamp: str) -> str:
    """Publish a private validated backup; never expose mongodump diagnostics."""
    if not re.fullmatch(r"[0-9]{8}-[0-9]{6}", timestamp):
        raise ValueError("Invalid backup timestamp")
    script = r'''set -euo pipefail
umask 077
config="/etc/tnl/mongodump.yml"
if [[ ! -f "$config" || -L "$config" ]]; then
    printf '%s\n' 'Protected mongodump configuration is required.' >&2
    exit 1
fi
read -r owner mode <<< "$(stat -c '%u %a' -- "$config")"
if [[ "$owner" != 0 || ! "$mode" =~ ^(400|600)$ ]]; then
    printf '%s\n' 'Mongodump configuration must be root-owned with mode 0400 or 0600.' >&2
    exit 1
fi
stage=$(mktemp -d "/root/.tnl-pre-webp.XXXXXXXX")
trap 'rm -f -- "$stage/archive.gz" "$stage/dump.log"; rmdir -- "$stage"' EXIT
if ! mongodump --config="$config" --db tnl --gzip --archive="$stage/archive.gz" > "$stage/dump.log" 2>&1; then
    printf '%s\n' 'Pre-migration database backup failed; no media mutation started.' >&2
    exit 1
fi
if [[ ! -s "$stage/archive.gz" ]] || ! gzip -t "$stage/archive.gz" >/dev/null 2>&1; then
    printf '%s\n' 'Pre-migration backup is empty or invalid.' >&2
    exit 1
fi
chmod 600 -- "$stage/archive.gz"
target="/root/tnl-pre-webp-__TIMESTAMP__-${stage##*.}.archive.gz"
mv -- "$stage/archive.gz" "$target"
printf 'BACKUP_OK:%s\n' "$target"
'''.replace("__TIMESTAMP__", timestamp)
    output = ssh(DB_NODE, "bash --noprofile --norc -c " + shlex.quote(script), timeout=600).strip()
    expected = rf"BACKUP_OK:(/root/tnl-pre-webp-{re.escape(timestamp)}-[A-Za-z0-9]{{8}}\.archive\.gz)"
    match = re.fullmatch(expected, output)
    if not match:
        raise RuntimeError("Invalid pre-migration backup acknowledgment; refusing media mutation")
    return match.group(1)


def stage_verified_webp(source: str, local_webp: str, source_hash: str, webp_hash: str) -> None:
    """Publish a verified WebP without following symlinks or replacing other data."""
    validate_media_path(source)
    if not all(re.fullmatch(r"[0-9a-f]{64}", value) for value in (source_hash, webp_hash)):
        raise ValueError("Invalid media checksum")
    parent = remote_dirname(source)
    guard = ('set -euo pipefail\numask 077\n'
             f'source={shlex.quote(source)}\nroot={shlex.quote(MEDIA_ROOT)}\n'
             '[[ -f "$source" && ! -L "$source" && "$(realpath -e -- "$source")" == "$source" && '
             '"$(realpath -e -- "$root")" == "$root" ]]\n')
    create = guard + f"mktemp -d -- {shlex.quote(parent + '/.tnl-webp-upload.XXXXXXXX')}"
    directory = ssh(APP_NODE, "bash --noprofile --norc -c " + shlex.quote(create)).strip()
    if not re.fullmatch(re.escape(parent) + r"/\.tnl-webp-upload\.[A-Za-z0-9]{8}", directory):
        raise RuntimeError("Unexpected private upload staging path")
    candidate = directory + "/candidate.webp"
    try:
        scp_to(APP_NODE, local_webp, candidate)
        publish = guard + f'''candidate={shlex.quote(candidate)}
target={shlex.quote(source[:-4] + '.webp')}
[[ -f "$candidate" && ! -L "$candidate" ]]
[[ "$(sha256sum -- "$source" | cut -d' ' -f1)" == {source_hash} ]]
[[ "$(sha256sum -- "$candidate" | cut -d' ' -f1)" == {webp_hash} ]]
if [[ -e "$target" || -L "$target" ]]; then
    [[ -f "$target" && ! -L "$target" && "$(realpath -e -- "$target")" == "$target" ]]
    [[ "$(sha256sum -- "$target" | cut -d' ' -f1)" == {webp_hash} ]]
else
    chmod 644 -- "$candidate"
    ln -- "$candidate" "$target"
fi
printf '%s\\n' 'UPLOAD_OK'
'''
        if ssh(APP_NODE, "bash --noprofile --norc -c " + shlex.quote(publish)).strip() != "UPLOAD_OK":
            raise RuntimeError("Remote WebP checksum/publication verification failed")
    finally:
        ssh(APP_NODE, f"rm -f -- {shlex.quote(candidate)} && rmdir -- {shlex.quote(directory)}")


def archive_original(source: str, source_hash: str, timestamp: str) -> None:
    relative = validate_media_path(source)
    if not re.fullmatch(r"[0-9a-f]{64}", source_hash) or not re.fullmatch(r"[0-9]{8}-[0-9]{6}", timestamp):
        raise ValueError("Invalid archive metadata")
    destination = f"{ARCHIVE_ROOT_TEMPLATE.format(ts=timestamp)}/{relative}"
    script = f'''set -euo pipefail
umask 077
source={shlex.quote(source)}
destination={shlex.quote(destination)}
[[ -f "$source" && ! -L "$source" && "$(realpath -e -- "$source")" == "$source" ]]
[[ "$(sha256sum -- "$source" | cut -d' ' -f1)" == {source_hash} ]]
mkdir -p -- {shlex.quote(remote_dirname(destination))}
chmod 700 -- {shlex.quote(remote_dirname(destination))}
[[ ! -e "$destination" && ! -L "$destination" ]]
mv -n -- "$source" "$destination"
[[ ! -e "$source" && -f "$destination" ]]
printf '%s\\n' 'ARCHIVE_OK'
'''
    if ssh(APP_NODE, "bash --noprofile --norc -c " + shlex.quote(script)).strip() != "ARCHIVE_OK":
        raise RuntimeError("Original PNG archiving failed")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="convert files and rewrite DB URLs (default: dry-run)")
    parser.add_argument("--limit", type=int, default=0, help="process at most N files (0 = all)")
    parser.add_argument("--skip-db", action="store_true", help="skip the MongoDB URL rewrite pass")
    parser.add_argument("--archive-originals", action="store_true", help="archive PNGs after DB verification; requires prior review of references outside supported collections/URL formats")
    args = parser.parse_args()
    if args.limit < 0:
        parser.error("--limit must be zero or positive")
    if args.archive_originals and args.skip_db:
        parser.error("--archive-originals cannot be combined with --skip-db")

    pngs = list_pngs()
    assert_uploads_untouched(pngs)
    for path in pngs:
        validate_media_path(path)
    if args.limit:
        pngs = pngs[: args.limit]
    print(f"Found {len(pngs)} legacy PNG file(s) under {MEDIA_ROOT} on {APP_NODE}.")
    if not pngs:
        print("Nothing to migrate.")
        return 0

    remaining_before = 0 if args.skip_db else db_count_remaining(pngs)
    print(f"DB .png URL references before: {remaining_before}")

    converted: list[tuple[str, int, int, str, str]] = []
    failed: list[tuple[str, str]] = []
    if args.apply:
        try:
            from PIL import Image  # noqa: F401  — fail fast if Pillow is missing
        except ImportError:
            print("Pillow is required for --apply: pip install pillow", file=sys.stderr)
            return 2

    for rel in pngs:
        try:
            with tempfile.TemporaryDirectory() as td:
                local_png = f"{td}/in.png"
                scp_from(APP_NODE, rel, local_png)
                data = open(local_png, "rb").read()
            webp = convert_png_to_webp(data)
            converted.append((rel, len(data), len(webp), hashlib.sha256(data).hexdigest(), hashlib.sha256(webp).hexdigest()))
            print(f"  [convert-ok] {rel}: {len(data):,} B -> {len(webp):,} B")
        except Exception as exc:  # noqa: BLE001 — report and continue
            failed.append((rel, str(exc)))
            print(f"  [convert-FAIL] {rel}: {exc}")

    if not args.apply:
        print(f"\nDRY RUN — {len(converted)} file(s) convertible, {len(failed)} failed. Re-run with --apply to execute.")
        return 0
    if not converted:
        print("No verified conversions; no backup or remote mutation performed.", file=sys.stderr)
        return 1

    ts = time.strftime("%Y%m%d-%H%M%S")
    if not args.skip_db:
        print("Validating a protected pre-migration database backup on CT 116 ...")
        run_pre_migration_backup(ts)

    # 1. Publish verified WebP files. Keep every PNG until DB verification succeeds.
    uploaded = 0
    verified_paths = []
    for rel, _png_size, _webp_size, source_hash, webp_hash in converted:
        with tempfile.TemporaryDirectory() as td:
            local_png = f"{td}/in.png"
            local_webp = f"{td}/out.webp"
            scp_from(APP_NODE, rel, local_png)
            data = Path(local_png).read_bytes()
            if hashlib.sha256(data).hexdigest() != source_hash:
                raise RuntimeError("source PNG changed after planning")
            webp = convert_png_to_webp(data)
            with open(local_webp, "wb") as fh:
                fh.write(webp)
            if hashlib.sha256(webp).hexdigest() != webp_hash:
                raise RuntimeError("regenerated WebP checksum changed")
            stage_verified_webp(rel, local_webp, source_hash, webp_hash)
            verified_paths.append(rel)
            uploaded += 1
            print(f"  [uploaded+verified] {rel[:-4]}.webp; PNG retained pending database verification")

    # 2. Rewrite DB only after the backup and media upload checks succeed.
    if not args.skip_db:
        out = run_db_rewrite(verified_paths)
        print(out.strip())

        remaining_after = db_count_remaining(verified_paths)
        print(f"DB .png URL references after: {remaining_after}")
        if remaining_after != 0:
            print("WARNING: .png references remain — inspect manually.", file=sys.stderr)
            return 3
        if args.archive_originals:
            for rel, _png_size, _webp_size, source_hash, _webp_hash in converted:
                archive_original(rel, source_hash, ts)

    leftover = list_pngs()
    print(f"\nSummary: {uploaded} WebP(s) verified, {len(failed)} failed, {len(leftover)} PNG(s) remain (originals retained by default).")
    for rel, err in failed:
        print(f"  FAILED {rel}: {err}")
    # Files outside --limit remain intentionally untouched. --skip-db stages only.
    selected_leftover = set(leftover).intersection(pngs) if args.archive_originals else set()
    return 0 if uploaded == len(converted) and not selected_leftover and not failed else 1


if __name__ == "__main__":
    sys.exit(main())
