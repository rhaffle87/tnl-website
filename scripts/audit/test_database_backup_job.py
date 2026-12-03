"""Run backup shell logic only inside fixtures, with a fake mongodump and lock."""

import gzip
import os
import shutil
import subprocess
from pathlib import Path

import pytest


SOURCE = Path(__file__).resolve().parents[1] / "ops" / "tnl-backup-db.sh"
GIT_BASH = Path("C:/Program Files/Git/bin/bash.exe")
BASH = str(GIT_BASH) if GIT_BASH.exists() else shutil.which("bash")


def shell_path(path):
    value = Path(path).resolve().as_posix()
    return f"/{value[0].lower()}{value[2:]}" if os.name == "nt" else value


@pytest.fixture
def job(tmp_path):
    if not BASH:
        pytest.skip("Bash is required to exercise the isolated backup job")
    backup = tmp_path / "archives"
    metrics = tmp_path / "metrics" / "backup.prom"
    tools = tmp_path / "bin"
    tools.mkdir()
    config = tmp_path / "mongodump.yml"
    config.write_text('uri: "mongodb://fixture-user:FAKE_SECRET_DO_NOT_LOG@127.0.0.1/tnl"\n')
    trace = tmp_path / "arguments.txt"
    source = SOURCE.read_text(encoding="utf-8")
    # Remap the baseline's hardcoded paths as well: a regression test must never
    # create files in /var or invoke a real database, even before the fix exists.
    source = source.replace("/var/backups/tnl/db", shell_path(backup))
    source = source.replace("/var/lib/prometheus/node-exporter/tnl_backup.prom", shell_path(metrics))
    script = tmp_path / "job.sh"
    script.write_bytes(source.encode())
    fake_dump = tools / "mongodump"
    fake_dump.write_bytes(b'''#!/usr/bin/env bash
printf '%s\\n' "$@" > "$TRACE_ARGS"
archive=''
for arg in "$@"; do
  case "$arg" in --archive=*) archive="${arg#--archive=}";; esac
done
if [[ "$FAKE_DUMP_MODE" == fail ]]; then
  printf 'partial' > "$archive"
  printf 'Unauthorized FAKE_SECRET_DO_NOT_LOG\\n' >&2
  exit 23
fi
if [[ "$FAKE_DUMP_MODE" == corrupt ]]; then printf 'not gzip' > "$archive"; exit 0; fi
if [[ "$FAKE_DUMP_MODE" == empty ]]; then : > "$archive"; exit 0; fi
printf 'isolated database fixture' | gzip > "$archive"
''')
    # Git Bash has no util-linux flock. This double tests rejection/flow only;
    # it is not evidence of a real Linux cross-process locking integration test.
    fake_lock = tools / "flock"
    fake_lock.write_bytes(b'#!/usr/bin/env bash\nexit "${FAKE_LOCK_EXIT:-0}"\n')
    fake_stat = tools / "stat"
    fake_stat.write_bytes(b'''#!/usr/bin/env bash
if [[ "${@: -1}" == "$MONGO_BACKUP_CONFIG" && -n "${FIXTURE_STAT_MODE:-}${FIXTURE_STAT_OWNER:-}" ]]; then
  printf '%s %s\\n' "${FIXTURE_STAT_OWNER:-$EUID}" "${FIXTURE_STAT_MODE:-600}"
else
  exec /usr/bin/stat "$@"
fi
''')
    driver = tmp_path / "driver.sh"
    driver.write_bytes(b'''#!/usr/bin/env bash
set -eu
chmod 700 "$FIXTURE_BIN/mongodump" "$FIXTURE_BIN/flock" "$FIXTURE_BIN/stat"
if [[ -f "$MONGO_BACKUP_CONFIG" ]]; then chmod "${FIXTURE_CONFIG_MODE:-600}" "$MONGO_BACKUP_CONFIG"; fi
export PATH="$FIXTURE_BIN:$PATH"
exec bash "$FIXTURE_SCRIPT"
''')
    env = {
        **os.environ,
        "FIXTURE_BIN": shell_path(tools), "FIXTURE_SCRIPT": shell_path(script),
        "MONGO_BACKUP_CONFIG": shell_path(config), "TRACE_ARGS": shell_path(trace),
        "TNL_BACKUP_DIR": shell_path(backup), "TNL_BACKUP_METRICS_FILE": shell_path(metrics),
        "FAKE_DUMP_MODE": "success",
    }

    def run(**overrides):
        # Git Bash on NTFS does not model Linux chmod/group ownership reliably.
        # Simulate only config metadata there; Linux uses real chmod/stat.
        if os.name == "nt":
            overrides.setdefault("FIXTURE_STAT_MODE", overrides.get("FIXTURE_CONFIG_MODE", "600"))
        return subprocess.run([BASH, "--noprofile", "--norc", str(driver)],
                              env={**env, **overrides}, text=True, capture_output=True, timeout=30)

    return run, backup, metrics, trace


@pytest.mark.parametrize("mode", ["400", "600"])
def test_success_uses_protected_config_and_publishes_valid_archive(job, mode):
    run, backup, metrics, trace = job
    result = run(FIXTURE_CONFIG_MODE=mode)
    assert result.returncode == 0, result.stdout + result.stderr
    args = trace.read_text()
    assert "--config=" in args
    assert "--uri" not in args and "--password" not in args
    assert gzip.decompress((backup / "latest.archive.gz").read_bytes()) == b"isolated database fixture"
    assert 'tnl_backup_success{type="mongodb",target="ct_116"} 1' in metrics.read_text()
    assert "FAKE_SECRET_DO_NOT_LOG" not in result.stdout + result.stderr + args


def test_failed_dump_preserves_latest_and_exports_failure_without_leaking_output(job):
    run, backup, metrics, _trace = job
    backup.mkdir()
    previous = gzip.compress(b"previous verified fixture")
    (backup / "latest.archive.gz").write_bytes(previous)
    result = run(FAKE_DUMP_MODE="fail")
    assert result.returncode != 0
    assert (backup / "latest.archive.gz").read_bytes() == previous
    assert 'tnl_backup_success{type="mongodb",target="ct_116"} 0' in metrics.read_text()
    assert "FAKE_SECRET_DO_NOT_LOG" not in result.stdout + result.stderr
    assert not list(backup.glob("tnl-db-*.archive.gz")), "partial dumps must not look like complete backups"


def test_insecure_config_is_rejected_before_dump(job):
    run, _backup, _metrics, trace = job
    result = run(FIXTURE_CONFIG_MODE="644")
    assert result.returncode != 0
    assert not trace.exists()


@pytest.mark.parametrize("mode", ["corrupt", "empty"])
def test_invalid_dump_does_not_replace_previous_backup(job, mode):
    run, backup, metrics, _trace = job
    backup.mkdir()
    previous = gzip.compress(b"old valid backup")
    (backup / "latest.archive.gz").write_bytes(previous)
    result = run(FAKE_DUMP_MODE=mode)
    assert result.returncode != 0
    assert (backup / "latest.archive.gz").read_bytes() == previous
    assert 'tnl_backup_success{type="mongodb",target="ct_116"} 0' in metrics.read_text()
    assert not list(backup.glob("tnl-db-*.archive.gz"))
    assert not list(backup.glob(".tnl-db.*"))


def test_wrong_config_owner_is_rejected_before_dump(job):
    run, _backup, _metrics, trace = job
    result = run(FIXTURE_STAT_OWNER="987654321")
    assert result.returncode != 0
    assert not trace.exists()


def test_lock_contention_does_not_start_dump_or_claim_a_new_attempt(job):
    run, _backup, metrics, trace = job
    result = run(FAKE_LOCK_EXIT="1")
    assert result.returncode == 75
    assert not trace.exists()
    assert not metrics.exists()


def test_rotation_preserves_minimum_completed_archives(job):
    run, backup, _metrics, _trace = job
    backup.mkdir()
    old = []
    for number in range(4):
        path = backup / f"tnl-db-20250101-00000{number}.archive.gz"
        path.write_bytes(gzip.compress(b"old fixture"))
        os.utime(path, (1000000000, 1000000000))
        old.append(path)
    result = run()
    assert result.returncode == 0, result.stderr
    completed = list(backup.glob("tnl-db-*.archive.gz"))
    assert len(completed) == 3
    assert not old[0].exists() and not old[1].exists()
    assert gzip.decompress((backup / "latest.archive.gz").read_bytes()) == b"isolated database fixture"
