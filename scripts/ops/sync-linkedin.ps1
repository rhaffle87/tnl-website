# Sync assistant LinkedIn URLs from docs/members-linkedin-template.json to MongoDB CT 116
[CmdletBinding()]
param (
    [string]$TemplatePath = "",
    [string]$TargetHost = "100.111.32.102"
)

$ErrorActionPreference = "Stop"

if (-not $TemplatePath) {
    $TemplatePath = Join-Path $PSScriptRoot "..\..\docs\members-linkedin-template.json"
}

$TemplatePath = [System.IO.Path]::GetFullPath($TemplatePath)

if (-not (Test-Path $TemplatePath)) {
    Write-Error "Template file not found at: $TemplatePath"
    exit 1
}

$raw = Get-Content -Raw -Path $TemplatePath -Encoding UTF8
$entries = $raw | ConvertFrom-Json

$toUpdate = @($entries | Where-Object { $_.linkedin -and $_.linkedin.Trim() -ne "" })

if ($toUpdate.Count -eq 0) {
    Write-Host "[INFO] No LinkedIn URLs populated in $TemplatePath yet." -ForegroundColor Yellow
    Write-Host "Populate the 'linkedin' field (e.g. 'https://linkedin.com/in/username') for any assistant and re-run this script."
    exit 0
}

foreach ($entry in $toUpdate) {
    $candidate = $entry.linkedin.Trim()
    if ($candidate -notmatch '^https://(?:[a-z0-9-]+\.)?linkedin\.com/') {
        throw "Invalid LinkedIn URL for '$($entry.name)': $candidate"
    }
}

Write-Host "Found $($toUpdate.Count) assistant(s) with LinkedIn URLs to sync." -ForegroundColor Cyan

# Build mongosh updates
$jsLines = @("const updates = " + ($toUpdate | ConvertTo-Json -Compress) + ";")
$jsLines += @'
let count = 0;
for (const item of updates) {
  const url = item.linkedin.trim();
  const res = db.members.updateOne(
    { name: item.name },
    { $set: { "social.linkedin": url } }
  );
  if (res.matchedCount > 0) {
    print(`[UPDATED] ${item.name} -> ${url}`);
    count++;
  } else {
    print(`[NOT FOUND] ${item.name}`);
  }
}
print(`\nTotal updated: ${count} of ${updates.length}`);
'@

$tempJs = Join-Path ([System.IO.Path]::GetTempPath()) ("sync-linkedin-" + [guid]::NewGuid().ToString("N") + ".js")
$jsLines -join "`n" | Out-File -FilePath $tempJs -Encoding utf8
$remoteDir = ""

try {
    Write-Host "Applying updates to MongoDB CT 116 ($TargetHost)..." -ForegroundColor Cyan
    $remoteDir = (& ssh -o BatchMode=yes "root@${TargetHost}" "mktemp -d /tmp/sync-linkedin.XXXXXXXX").Trim()
    if ($LASTEXITCODE -ne 0 -or -not $remoteDir) {
        throw "Failed to allocate remote staging directory on $TargetHost"
    }
    $remoteScript = "$remoteDir/sync.js"
    scp $tempJs "root@${TargetHost}:$remoteScript"
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to upload sync script to $TargetHost"
    }
    $remoteExec = @'
set -euo pipefail
if [ -f /etc/tnl/mongosh-migration.json ]; then
    URI=$(python3 -c 'import json; print(json.load(open("/etc/tnl/mongosh-migration.json"))["uri"])')
    mongosh "$URI" "REMOTE_SCRIPT" --quiet
else
    mongosh tnl "REMOTE_SCRIPT" --quiet
fi
'@.Replace("REMOTE_SCRIPT", $remoteScript).Replace("`r`n", "`n")
    ssh -o BatchMode=yes "root@${TargetHost}" $remoteExec
    if ($LASTEXITCODE -ne 0) {
        throw "Remote mongosh execution failed with exit code $LASTEXITCODE"
    }
    Write-Host "Sync completed successfully." -ForegroundColor Green
} finally {
    Remove-Item -Force $tempJs -ErrorAction SilentlyContinue
    if ($remoteDir) {
        ssh -o BatchMode=yes "root@${TargetHost}" "rm -rf -- '$remoteDir'" 2>$null | Out-Null
    }
}
