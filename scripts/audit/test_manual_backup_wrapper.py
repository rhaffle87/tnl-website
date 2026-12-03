"""Run the workstation backup wrapper with fake SSH/SCP and non-sensitive bytes."""

import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import pytest

POWERSHELL = shutil.which("pwsh") or shutil.which("powershell")
SUBJECT = Path(__file__).resolve().parents[1] / "deploy" / "backup-db.ps1"
PAYLOAD = b"fixture database bytes"


@pytest.fixture
def manual_backup(tmp_path):
    if not POWERSHELL:
        pytest.skip("PowerShell is required for the isolated workstation wrapper test")
    wrapper = tmp_path / "manual-fixture.ps1"
    wrapper.write_text(r'''param($Subject, $OutputDir, $Mode, $ExpectedHash, $Database, $RemoteConfig)
$ErrorActionPreference = "Stop"
$global:FixtureMode = $Mode
$global:FixtureHash = $ExpectedHash
$global:FixtureCommands = @()
$global:FixtureCleanups = 0
$global:LASTEXITCODE = 0
function global:ssh {
    $command = [string]$args[-1]
    $global:FixtureCommands += $command
    if ($command -match 'mktemp -d') {
        if ($global:FixtureMode -eq 'bad-staging') { Write-Output '/tmp/../../unrelated' }
        else { Write-Output '/tmp/tnl-db-backup.A1b2C3d4' }
    }
    elseif ($command -match 'mongodump' -and $global:FixtureMode -eq 'dump-failure') {
        Write-Output 'FAKE_SECRET_DO_NOT_LOG'
        $global:LASTEXITCODE = 2
        return
    }
    elseif ($command -match 'sha256sum') { Write-Output $global:FixtureHash }
    if ($command -match 'rm -f') { $global:FixtureCleanups++ }
    $global:LASTEXITCODE = 0
}
function global:ssh.exe { ssh @args }
function global:scp {
    $target = [string]$args[-1]
    $bytes = [System.Text.Encoding]::UTF8.GetBytes('fixture database bytes')
    if ($global:FixtureMode -eq 'empty') { $bytes = [byte[]]@() }
    [System.IO.File]::WriteAllBytes($target, $bytes)
    if ($global:FixtureMode -eq 'scp-failure') { $global:LASTEXITCODE = 1; return }
    $global:LASTEXITCODE = 0
}
function global:scp.exe { scp @args }
$ok = $false
$failure = ''
try {
    & $Subject -OutputDir $OutputDir -Database $Database -RemoteConfig $RemoteConfig
    if ($LASTEXITCODE -ne 0) { throw 'Backup script exited unsuccessfully.' }
    $ok = $true
} catch { $failure = $_.Exception.Message }
@{ok=$ok;error=$failure;commands=$global:FixtureCommands;cleanups=$global:FixtureCleanups} | ConvertTo-Json -Compress
''', encoding="utf-8")
    output = tmp_path / "output"

    def run(mode="success", expected_hash=None, database="tnl", config="/etc/tnl/mongodump.yml"):
        result = subprocess.run(
            [POWERSHELL, "-NoProfile", "-File", str(wrapper), "-Subject", str(SUBJECT),
             "-OutputDir", str(output), "-Mode", mode,
             "-ExpectedHash", expected_hash or hashlib.sha256(PAYLOAD).hexdigest(),
             "-Database", database, "-RemoteConfig", config],
            check=True, capture_output=True, text=True, timeout=30,
        )
        return json.loads(result.stdout.strip().splitlines()[-1]), output

    return run


def test_manual_backup_uses_config_instead_of_secret_uri_and_checks_copy(manual_backup):
    result, output = manual_backup()
    assert result["ok"], result["error"]
    commands = "\n".join(result["commands"])
    assert "--config=" in commands and "--uri" not in commands
    assert "sha256sum" in commands
    assert result["cleanups"] == 1
    assert [path.read_bytes() for path in output.glob("*.archive")] == [PAYLOAD]


@pytest.mark.parametrize("mode,expected_hash", [("empty", None), ("success", "0" * 64)])
def test_failed_download_is_not_published_and_remote_staging_is_cleaned(manual_backup, mode, expected_hash):
    result, output = manual_backup(mode, expected_hash)
    assert not result["ok"]
    assert result["cleanups"] == 1
    assert not list(output.glob("*.archive"))
    assert not list(output.glob("*.partial"))


@pytest.mark.parametrize("mode", ["dump-failure", "scp-failure"])
def test_remote_or_transfer_failure_is_not_published(manual_backup, mode):
    result, output = manual_backup(mode)
    assert not result["ok"]
    assert result["cleanups"] == 1
    assert "FAKE_SECRET_DO_NOT_LOG" not in result["error"]
    assert not list(output.glob("*.archive")) and not list(output.glob("*.partial"))


def test_unexpected_staging_path_is_never_used_or_cleaned(manual_backup):
    result, output = manual_backup("bad-staging")
    assert not result["ok"]
    assert len(result["commands"]) == 1 and result["cleanups"] == 0
    assert not list(output.glob("*.archive"))


@pytest.mark.parametrize("arguments", [{"database": "tnl; echo unsafe"}, {"config": "/tmp/untrusted.yml"}])
def test_untrusted_command_tokens_are_rejected_before_ssh(manual_backup, arguments):
    result, _output = manual_backup(**arguments)
    assert not result["ok"]
    assert result["commands"] == []


def test_invalid_remote_checksum_is_rejected_before_download(manual_backup):
    result, output = manual_backup(expected_hash="invalid")
    assert not result["ok"]
    assert result["cleanups"] == 1
    assert not list(output.glob("*.archive")) and not list(output.glob("*.partial"))
