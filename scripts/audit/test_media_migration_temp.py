"""Exercise migration staging with fake SSH/SCP; never run the migration remotely."""

import importlib.util
import tempfile
import shlex
from pathlib import Path

import pytest

from test_database_backup_job import shell_path
from test_legacy_backup_job import legacy_job as legacy_job_factory


@pytest.fixture(name="legacy_job")
def shared_legacy_job(tmp_path):
    return legacy_job_factory.__wrapped__(tmp_path)


@pytest.fixture
def migration(monkeypatch):
    source = Path(__file__).resolve().parents[1] / "ops" / "migrate-media-to-webp.py"
    spec = importlib.util.spec_from_file_location("media_migration_under_test", source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr("sys.argv", [str(source), "--apply", "--archive-originals"])
    paths = iter([["/opt/tnl/media/events/example.png"], []])
    monkeypatch.setattr(module, "list_pngs", lambda: next(paths))
    monkeypatch.setattr(module, "db_count_remaining", lambda *_paths: 0)
    monkeypatch.setattr(module.time, "strftime", lambda _format: "20261202-010203")
    monkeypatch.setattr(module, "convert_png_to_webp", lambda _data: b"webp")
    monkeypatch.setattr(module, "scp_from", lambda _host, _remote, local: Path(local).write_bytes(b"png"))
    transfers = []
    commands = []

    def upload(host, local, remote):
        transfers.append((host, Path(local), remote))
        assert Path(local).is_file()

    def ssh(_host, command, timeout=120):
        commands.append(command)
        if command.startswith("stat "):
            return "4"
        if command.startswith("mktemp "):
            return "/tmp/tnl-webp-rewrite.A1b2C3d4"
        if "mktemp -d --" in command and ".tnl-webp-upload" in command:
            return "/opt/tnl/media/events/.tnl-webp-upload.A1b2C3d4"
        if "UPLOAD_OK" in command:
            return "UPLOAD_OK"
        if "ARCHIVE_OK" in command:
            return "ARCHIVE_OK"
        if command.startswith("mongosh "):
            return "TOTAL_REWRITTEN=0"
        if "tnl-pre-webp" in command:
            return "BACKUP_OK:/root/tnl-pre-webp-20261202-010203-A1b2C3d4.archive.gz"
        return "BACKUP_OK"

    def reject_subprocess(*_args, **_kwargs):
        raise AssertionError("No subprocess or network operation is allowed in this test")

    monkeypatch.setattr(module, "scp_to", upload)
    monkeypatch.setattr(module, "ssh", ssh)
    monkeypatch.setattr(module.subprocess, "run", reject_subprocess)
    yield module, transfers, commands
    for _host, local, remote in transfers:
        if remote.endswith(".js"):
            local.unlink(missing_ok=True)


@pytest.mark.parametrize("location", ["local", "remote"])
def test_rewrite_script_uses_private_temporary_directories(migration, location):
    module, transfers, commands = migration
    assert module.main() == 0
    _host, local, remote = next(item for item in transfers if item[2].endswith(".js"))
    if location == "local":
        assert local.parent != Path(tempfile.gettempdir())
        assert not local.exists(), "local rewrite script must be removed after staging"
    else:
        assert remote == "/tmp/tnl-webp-rewrite.A1b2C3d4/rewrite.js"
        assert any(command.startswith("mktemp -d ") for command in commands)
        assert any(command.startswith("rm -f -- ") and "rmdir -- " in command for command in commands)


def test_upload_failure_cleans_private_staging(migration, monkeypatch):
    module, transfers, commands = migration

    def fail_upload(host, local, remote):
        transfers.append((host, Path(local), remote))
        raise RuntimeError("fixture upload failed")

    monkeypatch.setattr(module, "scp_to", fail_upload)
    with pytest.raises(RuntimeError, match="fixture upload failed"):
        module.run_db_rewrite(["/opt/tnl/media/events/example.png"])
    assert not transfers[0][1].exists()
    assert any(command.startswith("rm -f -- ") for command in commands)
    assert not any(command.startswith("mongosh ") for command in commands)


def test_unexpected_remote_path_never_runs_rewrite_or_cleanup(migration, monkeypatch):
    module, transfers, _commands = migration
    commands = []

    def unexpected_path(_host, command, timeout=120):
        commands.append(command)
        return "/tmp/unrelated; touch /tmp/do-not-execute"

    monkeypatch.setattr(module, "ssh", unexpected_path)
    with pytest.raises(RuntimeError, match="Unexpected remote temporary directory"):
        module.run_db_rewrite(["/opt/tnl/media/events/example.png"])
    assert len(commands) == 1
    assert transfers == []


def test_rewrite_failure_still_cleans_staging(migration, monkeypatch):
    module, transfers, commands = migration
    original_ssh = module.ssh

    def failing_rewrite(host, command, timeout=120):
        if command.startswith("mongosh "):
            raise RuntimeError("fixture rewrite failed")
        return original_ssh(host, command, timeout)

    monkeypatch.setattr(module, "ssh", failing_rewrite)
    with pytest.raises(RuntimeError, match="fixture rewrite failed"):
        module.run_db_rewrite(["/opt/tnl/media/events/example.png"])
    assert not transfers[0][1].exists()
    assert any(command.startswith("rm -f -- ") for command in commands)


def test_conversion_drift_stops_before_upload_or_archiving(migration, monkeypatch):
    module, transfers, commands = migration
    conversions = iter([b"webp", b"different"])
    monkeypatch.setattr(module, "convert_png_to_webp", lambda _data: next(conversions))
    with pytest.raises(RuntimeError, match="regenerated WebP checksum changed"):
        module.main()
    assert transfers == []
    assert len(commands) == 1 and "mongodump" in commands[0]


def test_backup_precedes_media_mutation_and_uses_protected_configuration(migration):
    module, _transfers, commands = migration
    assert module.main() == 0
    backup_index = next(i for i, command in enumerate(commands) if "mongodump" in command)
    mutation_index = next(i for i, command in enumerate(commands) if "mkdir -p" in command)
    assert backup_index < mutation_index, "backup must precede uploads and archiving originals"
    backup = commands[backup_index]
    assert "--config=" in backup and "/etc/tnl/mongodump.yml" in backup
    assert "--uri" not in backup and "--password" not in backup
    assert "gzip -t" in backup and "umask 077" in backup


def test_backup_failure_stops_before_any_upload_or_media_mutation(migration, monkeypatch):
    module, transfers, commands = migration
    original_ssh = module.ssh

    def fail_backup(host, command, timeout=120):
        if "mongodump" in command:
            raise RuntimeError("fixture backup failed")
        return original_ssh(host, command, timeout)

    monkeypatch.setattr(module, "ssh", fail_backup)
    with pytest.raises(RuntimeError, match="fixture backup failed"):
        module.main()
    assert transfers == []
    assert not any("mkdir -p" in command or "mv " in command for command in commands)


def test_backup_acknowledgment_must_name_expected_archive(migration, monkeypatch):
    module, _transfers, _commands = migration
    monkeypatch.setattr(module, "ssh", lambda *_args, **_kwargs: "BACKUP_OK:/tmp/foreign.archive.gz")
    with pytest.raises(RuntimeError, match="backup acknowledgment"):
        module.run_pre_migration_backup("20261202-010203")


def test_backup_rejects_untrusted_timestamp_before_ssh(migration):
    module, _transfers, commands = migration
    with pytest.raises(ValueError, match="timestamp"):
        module.run_pre_migration_backup("x; whoami")
    assert commands == []


@pytest.mark.parametrize("mode", ["dry-run", "skip-db"])
def test_no_database_backup_or_rewrite_when_not_requested(migration, monkeypatch, mode):
    module, transfers, commands = migration
    arguments = ["migration.py"] if mode == "dry-run" else ["migration.py", "--apply", "--skip-db"]
    monkeypatch.setattr("sys.argv", arguments)
    assert module.main() == 0
    assert not any("mongodump" in command or command.startswith("mongosh ") for command in commands)
    if mode == "dry-run":
        assert transfers == [] and commands == []
    else:
        assert all(not remote.endswith(".js") for _host, _local, remote in transfers)
        assert not any("ARCHIVE_OK" in command for command in commands)


@pytest.mark.parametrize("scenario", ["limit", "conversion-failure", "rewrite-failure", "upload-failure"])
def test_scoped_pipeline_preserves_originals_until_database_verification(migration, monkeypatch, scenario):
    module, _transfers, _commands = migration
    selected = ["/opt/tnl/media/events/first.png", "/opt/tnl/media/events/second.png"]
    remaining = [selected[1]] if scenario in ("limit", "conversion-failure") else []
    listings = iter([selected, remaining])
    monkeypatch.setattr(module, "list_pngs", lambda: next(listings))
    if scenario == "limit":
        monkeypatch.setattr("sys.argv", ["migration.py", "--apply", "--archive-originals", "--limit", "1"])
    def download(_host, remote, local):
        Path(local).write_bytes(b"bad" if remote.endswith("second.png") and scenario == "conversion-failure" else b"png")
    monkeypatch.setattr(module, "scp_from", download)
    def convert(data):
        if data == b"bad":
            raise ValueError("fixture conversion rejected")
        return b"webp"
    monkeypatch.setattr(module, "convert_png_to_webp", convert)
    phases = []
    def stage(path, *_args):
        phases.append(("upload", path))
        if scenario == "upload-failure":
            raise RuntimeError("fixture upload rejected")
    def rewrite(paths):
        phases.append(("rewrite", list(paths)))
        if scenario == "rewrite-failure":
            raise RuntimeError("fixture rewrite rejected")
        return "TOTAL_REWRITTEN=1"
    def count(paths):
        phases.append(("count", list(paths)))
        return 0
    monkeypatch.setattr(module, "stage_verified_webp", stage)
    monkeypatch.setattr(module, "run_db_rewrite", rewrite)
    monkeypatch.setattr(module, "db_count_remaining", count)
    monkeypatch.setattr(module, "archive_original", lambda path, *_args: phases.append(("archive", path)))
    if scenario.endswith("failure") and scenario != "conversion-failure":
        with pytest.raises(RuntimeError, match="fixture .* rejected"):
            module.main()
        assert not any(phase == "archive" for phase, _ in phases)
        if scenario == "upload-failure":
            assert not any(phase == "rewrite" for phase, _ in phases)
    else:
        assert module.main() == (1 if scenario == "conversion-failure" else 0)
        assert ("rewrite", [selected[0]]) in phases
        assert ("archive", selected[0]) in phases
        assert ("archive", selected[1]) not in phases
        rewrite_index = next(index for index, phase in enumerate(phases) if phase[0] == "rewrite")
        assert phases[rewrite_index + 1] == ("count", [selected[0]])
        assert phases[rewrite_index + 2] == ("archive", selected[0])


def test_same_size_source_change_stops_before_upload(migration, monkeypatch):
    module, transfers, _commands = migration
    contents = iter([b"png", b"xyz"])
    monkeypatch.setattr(module, "scp_from", lambda _host, _remote, local: Path(local).write_bytes(next(contents)))
    with pytest.raises(RuntimeError, match="source PNG changed"):
        module.main()
    assert transfers == []


def test_default_apply_retains_originals_after_success(migration, monkeypatch):
    module, _transfers, commands = migration
    monkeypatch.setattr("sys.argv", ["migration.py", "--apply"])
    monkeypatch.setattr(module, "list_pngs", lambda: ["/opt/tnl/media/events/example.png"])
    assert module.main() == 0
    assert not any("ARCHIVE_OK" in command for command in commands)


@pytest.mark.parametrize("arguments", [["--apply", "--limit", "-1"], ["--apply", "--skip-db", "--archive-originals"]])
def test_invalid_cli_combinations_stop_before_remote_calls(migration, monkeypatch, arguments):
    module, transfers, commands = migration
    monkeypatch.setattr("sys.argv", ["migration.py", *arguments])
    monkeypatch.setattr(module, "list_pngs", lambda: pytest.fail("invalid arguments must stop before SSH"))
    with pytest.raises(SystemExit) as error:
        module.main()
    assert error.value.code == 2 and transfers == [] and commands == []


@pytest.mark.parametrize("mode,config_mode,success", [
    ("success", "600", True), ("success", "400", True),
    ("fail", "600", False), ("corrupt", "600", False),
    ("empty", "600", False), ("success", "644", False),
])
def test_pre_migration_backup_shell_with_fake_tools(migration, legacy_job, monkeypatch, mode, config_mode, success):
    module, _transfers, _commands = migration
    run, backup, trace, config = legacy_job
    backup.mkdir()
    results = []

    def execute_isolated_shell(_host, command, timeout=120):
        # Execute only a path-remapped shell payload with fake mongodump/stat.
        # No real SSH, /root or /etc writes can occur in this fixture.
        payload = shlex.split(command)[-1]
        payload = payload.replace("/etc/tnl/mongodump.yml", shell_path(config))
        payload = payload.replace("/root/", shell_path(backup) + "/")
        result = run(script_text=payload, FAKE_DUMP_MODE=mode,
                     FIXTURE_CONFIG_OWNER="0", FIXTURE_CONFIG_MODE=config_mode)
        results.append(result)
        if result.returncode:
            raise RuntimeError("isolated backup rejected: " + result.stderr)
        return result.stdout.replace(shell_path(backup) + "/", "/root/")

    monkeypatch.setattr(module, "ssh", execute_isolated_shell)
    if success:
        archive = module.run_pre_migration_backup("20261202-010203")
        assert (backup / Path(archive).name).is_file()
        assert "--config=" in trace.read_text() and "--uri" not in trace.read_text()
    else:
        with pytest.raises(RuntimeError, match="isolated backup rejected"):
            module.run_pre_migration_backup("20261202-010203")
        assert not list(backup.glob("*.archive.gz"))
    assert not list(backup.glob(".tnl-pre-webp.*"))
    assert all("FAKE_SECRET" not in result.stdout + result.stderr for result in results)
