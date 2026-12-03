"""Execute the container backup only with temporary paths and fake database tools."""

import gzip
import os
import subprocess
import time
from pathlib import Path

import pytest

from test_database_backup_job import BASH, shell_path

RUN_LOCAL_FIXTURE = subprocess.run


@pytest.fixture
def legacy_job(tmp_path):
    if not BASH:
        pytest.skip("Bash is required for the isolated legacy backup fixture")
    backup = tmp_path / "backups"
    media = tmp_path / "media"
    media.mkdir()
    (media / "public.txt").write_text("fixture media")
    config = tmp_path / "mongodump.yml"
    config.write_text('uri: "mongodb://fixture:FAKE_SECRET@localhost/tnl"\n')
    tools = tmp_path / "bin"
    tools.mkdir()
    trace = tmp_path / "args.txt"
    source = Path(__file__).resolve().parents[1] / "ops" / "backup.sh"
    script = tmp_path / "backup.sh"
    script.write_bytes(source.read_bytes())
    (tools / "mongodump").write_bytes(b'''#!/usr/bin/env bash
printf '%s\\n' "$@" > "$TRACE_ARGS"
archive=''
for arg in "$@"; do case "$arg" in --archive=*) archive="${arg#--archive=}";; esac; done
if [[ "$FAKE_DUMP_MODE" == fail ]]; then printf 'FAKE_SECRET' >&2; exit 23; fi
if [[ "$FAKE_DUMP_MODE" == corrupt ]]; then printf invalid > "$archive"; exit 0; fi
if [[ "$FAKE_DUMP_MODE" == empty ]]; then : > "$archive"; exit 0; fi
printf 'fixture database' | gzip > "$archive"
''')
    (tools / "stat").write_bytes(b'''#!/usr/bin/env bash
if [[ "${@: -1}" == "$MONGO_BACKUP_CONFIG" ]]; then
  printf '%s %s\\n' "${FIXTURE_CONFIG_OWNER:-$EUID}" "${FIXTURE_CONFIG_MODE:-600}"
else exec /usr/bin/stat "$@"; fi
''')
    (tools / "flock").write_bytes(b'#!/usr/bin/env bash\nexit "${FIXTURE_LOCK_EXIT:-0}"\n')
    (tools / "tar").write_bytes(b'''#!/usr/bin/env bash
if [[ "${FIXTURE_TAR_FAIL:-0}" == 1 ]]; then exit 24; fi
exec /usr/bin/tar "$@"
''')
    driver = tmp_path / "driver.sh"
    driver.write_bytes(b'''#!/usr/bin/env bash
set -eu
chmod 700 "$FIXTURE_BIN/"*
export PATH="$FIXTURE_BIN:$PATH"
exec bash "$FIXTURE_SCRIPT"
''')
    env = {**os.environ, "BACKUP_DIR": shell_path(backup), "MEDIA_DIR": shell_path(media),
           "MONGO_BACKUP_CONFIG": shell_path(config), "DB_NAME": "tnl", "RETENTION_DAYS": "14",
           "FIXTURE_BIN": shell_path(tools), "FIXTURE_SCRIPT": shell_path(script),
           "TRACE_ARGS": shell_path(trace), "FAKE_DUMP_MODE": "success",
           "MONGO_URL": "mongodb://fixture:FAKE_SECRET@localhost/tnl"}

    def run(script_text=None, **overrides):
        if script_text is not None:
            script.write_bytes(script_text.encode())
        return RUN_LOCAL_FIXTURE([BASH, "--noprofile", "--norc", str(driver)],
                                 env={**env, **overrides}, capture_output=True, text=True, timeout=30)

    return run, backup, trace, config


def test_legacy_backup_uses_config_and_publishes_verified_database_and_relative_media(legacy_job):
    run, backup, trace, _config = legacy_job
    result = run()
    assert result.returncode == 0, result.stdout + result.stderr
    args = trace.read_text()
    assert "--config=" in args and "--uri" not in args
    assert "FAKE_SECRET" not in args + result.stdout + result.stderr
    archives = list(backup.glob("db-*.archive"))
    assert len(archives) == 1 and gzip.decompress(archives[0].read_bytes()) == b"fixture database"
    import tarfile
    with tarfile.open(next(backup.glob("media-*.tar.gz"))) as media:
        assert "./public.txt" in media.getnames()
        assert not any(name.startswith("/") or ".." in Path(name).parts for name in media.getnames())


@pytest.mark.parametrize("override", [
    {"FAKE_DUMP_MODE": "fail"}, {"FAKE_DUMP_MODE": "corrupt"}, {"FAKE_DUMP_MODE": "empty"},
    {"FIXTURE_TAR_FAIL": "1"}, {"FIXTURE_CONFIG_MODE": "644"},
    {"FIXTURE_CONFIG_OWNER": "99999"}, {"DB_NAME": "tnl;touch bad"},
    {"RETENTION_DAYS": "-1"}, {"FIXTURE_LOCK_EXIT": "1"},
])
def test_legacy_failure_never_publishes_partial_or_deletes_existing_backup(legacy_job, override):
    run, backup, _trace, _config = legacy_job
    backup.mkdir()
    previous = backup / "db-2000-01-01.archive"
    previous.write_bytes(gzip.compress(b"previous"))
    result = run(**override)
    assert result.returncode != 0
    assert previous.exists()
    assert len(list(backup.glob("db-*.archive"))) == 1
    assert not list(backup.glob("media-*.tar.gz"))
    assert not list(backup.glob(".tnl-backup.*"))
    assert "FAKE_SECRET" not in result.stdout + result.stderr


def test_missing_configuration_rejected_before_dump(legacy_job):
    run, _backup, trace, config = legacy_job
    config.unlink()
    result = run()
    assert result.returncode != 0
    assert not trace.exists()


def test_retention_preserves_three_archives_and_latest_backup(legacy_job):
    run, backup, _trace, _config = legacy_job
    backup.mkdir()
    old_time = time.time() - 30 * 86400
    for index in range(5):
        archive = backup / f"db-2000-01-0{index + 1}.archive"
        archive.write_bytes(gzip.compress(b"previous"))
        os.utime(archive, (old_time, old_time))
    result = run()
    assert result.returncode == 0, result.stderr
    archives = list(backup.glob("db-*.archive"))
    assert len(archives) == 3
    assert any(gzip.decompress(path.read_bytes()) == b"fixture database" for path in archives)


def test_repeated_backups_keep_separate_archives(legacy_job):
    run, backup, _trace, _config = legacy_job
    first = run()
    second = run()
    assert first.returncode == second.returncode == 0
    assert len(list(backup.glob("db-*.archive"))) == 2
    assert len(list(backup.glob("media-*.tar.gz"))) == 2
