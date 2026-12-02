"""Test the real PowerShell drill wrapper with fake Docker and tiny local archives."""

import gzip
import io
import json
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

import pytest

POWERSHELL = shutil.which("pwsh") or shutil.which("powershell")
SUBJECT = Path(__file__).resolve().parents[1] / "ops" / "restore-drill.ps1"


@pytest.fixture
def drill(tmp_path):
    if not POWERSHELL:
        pytest.skip("PowerShell is required for the restore wrapper regression")
    database = tmp_path / "database.archive.gz"
    database.write_bytes(gzip.compress(b"isolated fake database; Docker is mocked"))
    media = tmp_path / "media.tar.gz"
    wrapper = tmp_path / "restore-fixture.ps1"
    wrapper.write_text(r'''param($Subject, $Database, $Media, $Python, $Metadata)
$ErrorActionPreference = "Stop"
$global:FixturePython = $Python
$global:FixtureMetadata = $Metadata
$global:FixtureStops = 0
$global:FixtureRun = @()
function global:python.exe {
    & $global:FixturePython @args
    $global:LASTEXITCODE = $LASTEXITCODE
}
function global:docker.exe {
    if ($args[0] -eq "run") {
        $global:FixtureRun = @($args)
        Write-Output "isolated-fixture-container"
    } elseif ($args[0] -eq "stop") {
        $global:FixtureStops++
    } elseif ($args[0] -eq "exec" -and $args[2] -eq "mongosh") {
        if (($args -join " ") -match "getSiblingDB") {
            $global:FixtureMetadata -split "`n" | Write-Output
        } else { Write-Output "1" }
    }
    $global:LASTEXITCODE = 0
}
$ok = $false
$failure = ""
try {
    & $Subject -DatabaseArchive $Database -MediaArchive $Media
    $ok = $true
} catch { $failure = $_.Exception.Message }
@{ ok=$ok; error=$failure; stops=$global:FixtureStops; dockerRun=$global:FixtureRun } | ConvertTo-Json -Compress
''', encoding="utf-8")

    def run(metadata, media_name="media/fixture.txt", symlink=False):
        with tarfile.open(media, "w:gz") as archive:
            item = tarfile.TarInfo(media_name)
            if symlink:
                item.type = tarfile.SYMTYPE
                item.linkname = "../outside"
                archive.addfile(item)
            else:
                item.size = 7
                archive.addfile(item, io.BytesIO(b"fixture"))
        result = subprocess.run(
            [POWERSHELL, "-NoProfile", "-File", str(wrapper), "-Subject", str(SUBJECT),
             "-Database", str(database), "-Media", str(media), "-Python", sys.executable,
             "-Metadata", metadata], text=True, capture_output=True, check=True, timeout=30,
        )
        return json.loads(result.stdout.strip().splitlines()[-1])

    return run


def test_single_line_restore_summary_is_parsed_as_a_line_not_its_last_character(drill):
    result = drill("2 3")
    assert result["ok"], result["error"]
    assert result["stops"] == 1
    assert "--network" in result["dockerRun"] and "none" in result["dockerRun"]


def test_multi_line_native_metadata_retains_final_complete_line(drill):
    result = drill("fixture banner\n2 3")
    assert result["ok"], result["error"]
    assert result["stops"] == 1


@pytest.mark.parametrize(("name", "symlink"), [("../escape.txt", False), ("/absolute.txt", False), ("media/link", True)])
def test_unsafe_media_is_rejected_before_starting_a_container(drill, name, symlink):
    result = drill("2 3", media_name=name, symlink=symlink)
    assert not result["ok"]
    assert "Media archive validation failed" in result["error"]
    assert result["dockerRun"] == [] and result["stops"] == 0


def test_bad_restore_summary_fails_and_stops_the_fixture_container(drill):
    result = drill("not valid metadata")
    assert not result["ok"]
    assert "invalid verification metadata" in result["error"]
    assert result["stops"] == 1
