"""Exercise upload/archive shell boundaries on local fixture files, without SSH."""

import hashlib
import importlib.util
import os
import shlex
import shutil
from pathlib import Path

import pytest

from test_database_backup_job import shell_path
from test_legacy_backup_job import legacy_job as legacy_job_factory


def local_path(remote):
    return Path(remote[1] + ":" + remote[2:]) if os.name == "nt" else Path(remote)


@pytest.fixture
def publication(tmp_path, monkeypatch):
    run, backup, _trace, _config = legacy_job_factory.__wrapped__(tmp_path)
    media = tmp_path / "media"
    events = media / "events"
    events.mkdir()
    original = events / "example.png"
    original.write_bytes(b"original png fixture")
    candidate = tmp_path / "converted.webp"
    candidate.write_bytes(b"verified webp fixture")
    spec = importlib.util.spec_from_file_location("migration_publication", Path(__file__).resolve().parents[1] / "ops" / "migrate-media-to-webp.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(module, "MEDIA_ROOT", shell_path(media))
    monkeypatch.setattr(module, "ARCHIVE_ROOT_TEMPLATE", shell_path(backup) + "/archive-{ts}")
    commands = []
    def ssh(_host, command, timeout=120):
        commands.append(command)
        payload = shlex.split(command)[-1] if command.startswith("bash ") else command
        result = run(script_text=payload)
        if result.returncode:
            raise RuntimeError("fixture shell operation rejected: " + result.stderr)
        return result.stdout
    monkeypatch.setattr(module, "ssh", ssh)
    monkeypatch.setattr(module, "scp_to", lambda _host, source, target: shutil.copyfile(source, local_path(target)))
    return module, original, candidate, backup, commands


def publish(module, original, candidate):
    module.stage_verified_webp(shell_path(original), str(candidate),
                              hashlib.sha256(b"original png fixture").hexdigest(),
                              hashlib.sha256(b"verified webp fixture").hexdigest())


def test_verified_upload_keeps_png_and_publishes_exact_bytes(publication):
    module, original, candidate, _backup, _commands = publication
    publish(module, original, candidate)
    assert original.read_bytes() == b"original png fixture"
    assert original.with_suffix(".webp").read_bytes() == candidate.read_bytes()
    assert not list(original.parent.glob(".tnl-webp-upload.*"))


@pytest.mark.parametrize("failure", ["existing-target", "changed-source", "corrupt-transfer", "failed-transfer"])
def test_failed_upload_does_not_overwrite_target_or_remove_png(publication, monkeypatch, failure):
    module, original, candidate, _backup, _commands = publication
    destination = original.with_suffix(".webp")
    if failure == "existing-target":
        destination.write_bytes(b"different existing webp")
    elif failure == "changed-source":
        original.write_bytes(b"concurrent png edit")
    else:
        def upload(_host, _source, target):
            if failure == "failed-transfer":
                raise RuntimeError("fixture failed transfer")
            local_path(target).write_bytes(b"corrupt transfer")
        monkeypatch.setattr(module, "scp_to", upload)
    with pytest.raises(RuntimeError):
        publish(module, original, candidate)
    assert original.exists()
    if failure == "existing-target":
        assert destination.read_bytes() == b"different existing webp"
    else:
        assert not destination.exists()
    assert not list(original.parent.glob(".tnl-webp-upload.*"))


def test_existing_identical_target_is_safe_to_resume(publication):
    module, original, candidate, _backup, _commands = publication
    original.with_suffix(".webp").write_bytes(candidate.read_bytes())
    publish(module, original, candidate)
    assert original.exists()
    assert original.with_suffix(".webp").read_bytes() == candidate.read_bytes()


@pytest.mark.parametrize("failure", ["existing-archive", "changed-source"])
def test_archiving_refuses_collision_or_source_drift(publication, failure):
    module, original, _candidate, backup, _commands = publication
    archive = backup / "archive-20261202-010203" / "events" / "example.png"
    if failure == "existing-archive":
        archive.parent.mkdir(parents=True)
        archive.write_bytes(b"previous preserved archive")
    else:
        original.write_bytes(b"concurrent png edit")
    with pytest.raises(RuntimeError):
        module.archive_original(shell_path(original), hashlib.sha256(b"original png fixture").hexdigest(), "20261202-010203")
    assert original.exists()
    if failure == "existing-archive":
        assert archive.read_bytes() == b"previous preserved archive"


def test_archiving_moves_original_only_to_expected_location(publication):
    module, original, _candidate, backup, _commands = publication
    module.archive_original(shell_path(original), hashlib.sha256(original.read_bytes()).hexdigest(), "20261202-010203")
    assert not original.exists()
    assert (backup / "archive-20261202-010203" / "events" / "example.png").read_bytes() == b"original png fixture"
