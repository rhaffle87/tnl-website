"""Inventory every tracked file without printing source text or secret values.

This is automated coverage, not a claim that every line received manual review.
Run from the repository root. Output belongs outside the source tree by default.
"""

import argparse
import ast
import csv
import hashlib
import json
import subprocess
from collections import Counter, defaultdict
from pathlib import Path


def inventory(root: Path) -> tuple[list[dict], dict]:
    result = subprocess.run(
        ["git", "-c", "core.fsmonitor=false", "ls-files", "-z"],
        cwd=root, check=True, capture_output=True,
    )
    rows = []
    hashes = defaultdict(list)
    for name in sorted(result.stdout.decode("utf-8").split("\0")):
        if not name:
            continue
        path = root / name
        if not path.is_file():
            rows.append({"path": name, "status": "missing"})
            continue
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        hashes[digest].append(name)
        text = None
        encoding = "binary"
        if b"\0" not in data:
            for candidate in ("utf-8-sig", "cp1252"):
                try:
                    text = data.decode(candidate)
                    encoding = candidate
                    break
                except UnicodeDecodeError:
                    continue
        category = (
            "test" if "/tests/" in name or "/__tests__/" in name or "/e2e/" in name
            else "documentation" if name.endswith(".md")
            else "dependency-lock" if "lock" in path.name or path.name in ("requirements.txt", "requirements-dev.txt")
            else "application" if name.startswith(("backend/", "frontend/src/", "figma-plugin/"))
            else "operations" if name.startswith(("scripts/", ".github/"))
            else "asset-or-config"
        )
        checks = []
        if path.suffix == ".py" and text is not None:
            try:
                ast.parse(text, filename=name)
                checks.append("python-parse-ok")
            except SyntaxError:
                checks.append("python-parse-error")
        if path.name.startswith("tsconfig") and path.suffix == ".json":
            checks.append("jsonc-use-typescript-check")
        elif path.suffix == ".json" and text is not None:
            try:
                json.loads(text)
                checks.append("json-parse-ok")
            except ValueError:
                checks.append("json-parse-error")
        rows.append({
            "path": name, "category": category, "bytes": len(data),
            "lines": len(text.splitlines()) if text is not None else "",
            "sha256": digest, "encoding": encoding, "checks": ";".join(checks),
            "status": "automated-inventory-only",
        })
    return rows, {
        "files": len(rows), "categories": dict(Counter(r.get("category", "missing") for r in rows)),
        "bytes": sum(r.get("bytes", 0) for r in rows),
        "non_utf8_text": [r["path"] for r in rows if r.get("encoding") == "cp1252"],
        "parse_errors": [r["path"] for r in rows if "parse-error" in r.get("checks", "")],
        "duplicate_groups": [names for names in hashes.values() if len(names) > 1],
        "largest_sources": sorted(
            [{"path": r["path"], "lines": r["lines"]} for r in rows
             if r.get("category") in ("application", "operations") and isinstance(r.get("lines"), int)],
            key=lambda r: r["lines"], reverse=True,
        )[:20],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    rows, summary = inventory(root)
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / "inventory.csv").open("w", encoding="utf-8", newline="") as target:
        writer = csv.DictWriter(target, fieldnames=["path", "category", "bytes", "lines", "sha256", "encoding", "checks", "status"])
        writer.writeheader()
        writer.writerows(rows)
    (args.output / "inventory-summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
