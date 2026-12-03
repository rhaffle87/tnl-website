# Pure metadata validation shared by health-check.ps1 and isolated regressions.
function Get-BackupHealth {
    param (
        [string]$Metadata,
        [string]$ServiceState,
        [long]$NowUnix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds(),
        [int]$MaxAgeHours = 36
    )
    $parts = $Metadata.Trim() -split ','
    [long]$bytes = 0
    [long]$modified = 0
    if ($parts.Count -ne 2 -or -not [long]::TryParse($parts[0], [ref]$bytes) -or
        -not [long]::TryParse($parts[1], [ref]$modified) -or $bytes -le 0) {
        return @{ Status = 'FAIL'; Detail = 'Missing, empty, or unreadable backup target' }
    }
    $age = $NowUnix - $modified
    if ($age -lt -300 -or $age -gt ($MaxAgeHours * 3600)) {
        return @{ Status = 'FAIL'; Detail = "Backup age $([math]::Round($age / 3600, 1))h outside allowed window" }
    }
    if ($ServiceState -notmatch '(?m)^Result=success\r?$' -or
        $ServiceState -notmatch '(?m)^ExecMainStatus=0\r?$') {
        return @{ Status = 'FAIL'; Detail = 'Last scheduled backup service did not succeed' }
    }
    return @{ Status = 'OK'; Detail = "$bytes bytes; age $([math]::Round($age / 3600, 1))h; service succeeded" }
}
