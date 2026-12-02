"""Read-only PowerShell health evaluator regressions; never runs SSH or backup jobs."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

POWERSHELL = shutil.which("pwsh") or shutil.which("powershell")
HELPER = Path(__file__).resolve().parents[1] / "deploy" / "backup-health.ps1"


@pytest.mark.skipif(not POWERSHELL, reason="PowerShell is required for the pure backup-health evaluator")
@pytest.mark.parametrize(("metadata", "service", "expected"), [
    ("200,200000", "Result=success`nExecMainStatus=0", "OK"),
    ("200,1", "Result=success`nExecMainStatus=0", "FAIL"),
    ("0,200000", "Result=success`nExecMainStatus=0", "FAIL"),
    ("", "Result=success`nExecMainStatus=0", "FAIL"),
    ("200,300000", "Result=success`nExecMainStatus=0", "FAIL"),
    ("200,200000", "Result=exit-code`nExecMainStatus=1", "FAIL"),
    ("200,200000", "", "FAIL"),
])
def test_backup_health_rejects_stale_missing_failed_and_future_targets(metadata, service, expected):
    # Inputs are fixed fixtures, not commands supplied by an API/user.
    command = f'. \'{HELPER}\'; Get-BackupHealth -Metadata "{metadata}" -ServiceState "{service}" -NowUnix 200100 | ConvertTo-Json -Compress'
    result = subprocess.run([POWERSHELL, "-NoProfile", "-Command", command],
                            check=True, capture_output=True, text=True)
    assert json.loads(result.stdout)["Status"] == expected
