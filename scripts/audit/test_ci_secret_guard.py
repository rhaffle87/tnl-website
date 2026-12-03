"""Exercise the actual workflow guard in disposable repositories, without secrets."""

import shutil
import subprocess
import textwrap
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
GIT_BASH = Path("C:/Program Files/Git/bin/bash.exe")
BASH = str(GIT_BASH) if GIT_BASH.exists() else shutil.which("bash")


@pytest.mark.parametrize(("path", "expected"), [
    ("scripts/test/verify_mongo_workflows.py", 0),
    ("backend/latest_token.py", 1),
    ("scripts/ops/latest_token.py", 1),
])
def test_guard_excludes_dedicated_fixtures_but_checks_production_paths(tmp_path, path, expected):
    if not BASH:
        pytest.skip("Bash is needed to exercise the workflow guard")
    workflow = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
    step = workflow.split("      - name: Scan tracked sources for hardcoded credential assignments", 1)[1]
    script = textwrap.dedent(step.split("        run: |\n", 1)[1])
    script = script.replace("git grep", "git -c core.fsmonitor=false grep")
    subprocess.run(["git", "-c", "core.fsmonitor=false", "init", "--quiet", str(tmp_path)], check=True)
    source = tmp_path / path
    source.parent.mkdir(parents=True)
    source.write_text("API_KEY = 'guard-sentinel-not-a-credential'\n", encoding="utf-8")
    subprocess.run(["git", "-c", "core.fsmonitor=false", "add", "--", path], cwd=tmp_path, check=True)
    result = subprocess.run([BASH, "--noprofile", "--norc", "-c", script], cwd=tmp_path, capture_output=True)
    assert result.returncode == expected
