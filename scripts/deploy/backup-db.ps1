# Authenticated ad-hoc database backup. Remote credentials stay in a protected file.
param (
    [ValidateSet("100.111.32.102")]
    [string]$DbNode = "100.111.32.102",
    [ValidatePattern('^[A-Za-z0-9_-]+$')]
    [string]$Database = "tnl",
    [ValidatePattern('^/etc/tnl/[A-Za-z0-9][A-Za-z0-9._-]*\.ya?ml$')]
    [string]$RemoteConfig = "/etc/tnl/mongodump.yml",
    [string]$OutputDir = "$PSScriptRoot\..\..\backups\db"
)
$ErrorActionPreference = "Stop"
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$identifier = [guid]::NewGuid().ToString("N")
$localDir = [System.IO.Path]::GetFullPath($OutputDir)
New-Item -ItemType Directory -Path $localDir -Force | Out-Null
$localArchive = Join-Path $localDir ("{0}-backup-{1}-{2}.archive" -f $Database, $timestamp, $identifier)
$partialArchive = "$localArchive.partial"
$remoteDirectory = ""
$sshOptions = @("-T", "-o", "BatchMode=yes", "-o", "ConnectionAttempts=1",
    "-o", "ConnectTimeout=10", "-o", "ServerAliveInterval=5", "-o", "ServerAliveCountMax=3")
$scpOptions = @("-q", "-o", "BatchMode=yes", "-o", "ConnectionAttempts=1",
    "-o", "ConnectTimeout=10", "-o", "ServerAliveInterval=5", "-o", "ServerAliveCountMax=3")
try {
    $allocated = @(& ssh.exe @sshOptions "root@$DbNode" "umask 077; mktemp -d /tmp/tnl-db-backup.XXXXXXXX" 2>$null)
    if ($LASTEXITCODE -ne 0 -or $allocated.Count -eq 0) {
        throw "Could not allocate private remote backup staging."
    }
    $candidateDirectory = ([string]$allocated[-1]).Trim()
    if ($candidateDirectory -notmatch '^/tmp/tnl-db-backup\.[A-Za-z0-9]{8}$') {
        throw "Unexpected remote staging path; refusing backup."
    }
    $remoteDirectory = $candidateDirectory
    $remoteArchive = "$remoteDirectory/$Database.archive"
    # Only validated path/database tokens are substituted. Tool output stays
    # private; credentials are never sourced as shell code or placed in argv.
    $dumpTemplate = @'
set -eu
umask 077
config='__CONFIG__'
archive='__ARCHIVE__'
log='__LOG__'
if ! test -f "$config" || test -L "$config"; then
    printf '%s\n' 'Protected MongoDB backup config is required.' >&2
    exit 1
fi
case "$(stat -c '%u:%a' -- "$config")" in
    0:400|0:600) ;;
    *) printf '%s\n' 'Backup config must be root-owned with mode 0400 or 0600.' >&2; exit 1 ;;
esac
if ! mongodump --config="$config" --db='__DATABASE__' --archive="$archive" >"$log" 2>&1; then
    printf '%s\n' 'Mongodump failed; no archive will be published.' >&2
    exit 1
fi
test -s "$archive"
sha256sum -- "$archive" | cut -d ' ' -f 1
'@
    $dumpCommand = ($dumpTemplate.Replace('__CONFIG__', $RemoteConfig).Replace('__ARCHIVE__', $remoteArchive).Replace('__LOG__', "$remoteDirectory/dump.log").Replace('__DATABASE__', $Database)) -replace "`r`n", "`n"
    $metadata = @(& ssh.exe @sshOptions "root@$DbNode" $dumpCommand 2>$null)
    if ($LASTEXITCODE -ne 0 -or $metadata.Count -eq 0) {
        throw "Remote database dump failed; verify the protected config and backup account privileges."
    }
    $expectedHash = ([string]$metadata[-1]).Trim()
    if ($expectedHash -notmatch '^[A-Fa-f0-9]{64}$') {
        throw "Remote backup did not return a valid checksum."
    }
    & scp.exe @scpOptions ("root@" + $DbNode + ":" + $remoteArchive) $partialArchive 2>$null
    if ($LASTEXITCODE -ne 0) { throw "Backup download failed." }
    $file = Get-Item -LiteralPath $partialArchive
    if ($file.Length -le 0) { throw "Downloaded backup is empty." }
    $actualHash = (Get-FileHash -LiteralPath $partialArchive -Algorithm SHA256).Hash
    if ($actualHash -ne $expectedHash) { throw "Downloaded backup checksum does not match the remote archive." }
    Move-Item -LiteralPath $partialArchive -Destination $localArchive
    Write-Host "[SUCCESS] Backup download verified: $($file.Length) bytes."
    Write-Host "Local file: $localArchive"
}
finally {
    if (Test-Path -LiteralPath $partialArchive -PathType Leaf) {
        Remove-Item -LiteralPath $partialArchive -Force
    }
    if ($remoteDirectory) {
        # The directory passed a strict /tmp prefix/random-suffix allowlist above.
        $cleanup = "rm -f -- '$remoteDirectory/$Database.archive' '$remoteDirectory/dump.log'; rmdir -- '$remoteDirectory'"
        try {
            & ssh.exe @sshOptions "root@$DbNode" $cleanup 2>$null | Out-Null
            if ($LASTEXITCODE -ne 0) { Write-Warning "Private remote backup staging could not be cleaned." }
        } catch { Write-Warning "Private remote backup staging cleanup was unavailable." }
    }
}
# This ad-hoc .archive is uncompressed. Scheduled .archive.gz backups require --gzip.
# A checksum proves transfer integrity, not a successful database restore.
