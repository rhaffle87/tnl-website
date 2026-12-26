# Health Check across all TNL Proxmox LXC nodes via Tailscale
param (
    [string]$WebIp = "100.102.105.77",
    [string]$AppIp = "100.65.129.8",
    [string]$DbIp = "100.111.32.102",
    [string]$MonitorIp = "100.114.215.48"
)

. (Join-Path $PSScriptRoot 'backup-health.ps1')
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   TNL Studio Infrastructure Health Audit (Tailscale)     " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Timestamp: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')`n"

$results = [System.Collections.Generic.List[PSCustomObject]]::new()

function Test-NodeEndpoint {
    param ($Name, $HostTarget, $Port, $Type, $Url, $Expected)
    $status = "FAIL"
    $detail = ""
    
    try {
        if ($Type -eq "TCP") {
            $tcp = New-Object System.Net.Sockets.TcpClient
            $asyncResult = $tcp.BeginConnect($HostTarget, $Port, $null, $null)
            $wait = $asyncResult.AsyncWaitHandle.WaitOne(2000, $false)
            if ($wait -and $tcp.Connected) {
                $status = "OK"
                $detail = "Port $Port reachable"
                $tcp.EndConnect($asyncResult)
            } else {
                $detail = "Connection timeout"
            }
            $tcp.Close()
        } elseif ($Type -eq "HTTP") {
            $req = [System.Net.HttpWebRequest]::Create($Url)
            $req.Timeout = 4000
            $req.Method = "GET"
            $resp = $req.GetResponse()
            $code = [int]$resp.StatusCode
            if ($code -eq 200) {
                $status = "OK"
                $detail = "HTTP $code"
            } else {
                $detail = "HTTP $code"
            }
            $resp.Close()
        } elseif ($Type -eq "JSON") {
            $json = Invoke-RestMethod -Uri $Url -Method Get -TimeoutSec 4
            $status = "OK"
            $detail = ($json | ConvertTo-Json -Compress)
            if ($detail.Length -gt 35) { $detail = $detail.Substring(0, 32) + "..." }
        }
    } catch {
        $status = "FAIL"
        $detail = $_.Exception.Message
        if ($detail.Length -gt 35) { $detail = $detail.Substring(0, 32) + "..." }
    }

    return [PSCustomObject]@{
        Node = $Name
        Target = "$HostTarget"
        Test = if ($Type -eq "TCP") { "Port $Port" } else { $Url.Replace("http://$HostTarget", "") }
        Status = $status
        Detail = $detail
    }
}

# 1. CT 102 (labtnl-web)
$results.Add((Test-NodeEndpoint -Name "CT 102 (Web Edge)" -HostTarget $WebIp -Port 80 -Type "TCP"))
$results.Add((Test-NodeEndpoint -Name "CT 102 (Web Edge)" -HostTarget $WebIp -Type "HTTP" -Url "http://$WebIp/"))
$results.Add((Test-NodeEndpoint -Name "CT 102 (API Proxy)" -HostTarget $WebIp -Type "JSON" -Url "http://$WebIp/api/health"))
$results.Add((Test-NodeEndpoint -Name "CT 102 (Public Stats)" -HostTarget $WebIp -Type "JSON" -Url "http://$WebIp/api/public/stats"))
$bodyTempInfo = @(ssh -o BatchMode=yes -o ConnectTimeout=3 "root@$WebIp" "test -f /etc/tmpfiles.d/tnl-nginx-body.conf && stat -c %U:%G:%a /var/lib/nginx/body && runuser -u www-data -- test -w /var/lib/nginx/body" 2>$null)
$bodyTempExit = $LASTEXITCODE
$bodyTempReady = $bodyTempExit -eq 0 -and $bodyTempInfo -contains "www-data:www-data:700"
$results.Add([PSCustomObject]@{
    Node = "CT 102 (Upload Temp)"; Target = $WebIp; Test = "/var/lib/nginx/body owner/mode/write"
    Status = if ($bodyTempReady) { "OK" } else { "FAIL" }
    Detail = if ($bodyTempReady) { "www-data can write; tmpfiles rule installed" } else { "Expected www-data:www-data:700 and a writable directory" }
})

# 2. CT 103 (labtnl-app)
$results.Add((Test-NodeEndpoint -Name "CT 103 (Backend App)" -HostTarget $AppIp -Port 8001 -Type "TCP"))
$results.Add((Test-NodeEndpoint -Name "CT 103 (Frontend App)" -HostTarget $AppIp -Port 3000 -Type "TCP"))
$results.Add((Test-NodeEndpoint -Name "CT 103 (Direct Health)" -HostTarget $AppIp -Type "JSON" -Url "http://${AppIp}:8001/api/health"))

# 3. CT 116 (labtnl-db)
$results.Add((Test-NodeEndpoint -Name "CT 116 (MongoDB)" -HostTarget $DbIp -Port 27017 -Type "TCP"))

# 4. CT 117 (labtnl-monitor)
$results.Add((Test-NodeEndpoint -Name "CT 117 (Prometheus)" -HostTarget $MonitorIp -Port 9090 -Type "TCP"))
$results.Add((Test-NodeEndpoint -Name "CT 117 (Grafana)" -HostTarget $MonitorIp -Port 3000 -Type "TCP"))
$results.Add((Test-NodeEndpoint -Name "CT 117 (Graphify MCP)" -HostTarget $MonitorIp -Port 8080 -Type "TCP"))
$results.Add((Test-NodeEndpoint -Name "CT 117 (Graphify UI)" -HostTarget $MonitorIp -Type "JSON" -Url "http://${MonitorIp}:8081/healthz"))

# 5. Backup Status (CT 116 DB & CT 103 Media)
try {
    foreach ($backup in @(
        @{ Node = 'CT 116 (Backup DB)'; HostTarget = $DbIp; Path = '/var/backups/tnl/db/latest.archive.gz'; Service = 'tnl-backup-db.service' },
        @{ Node = 'CT 103 (Backup Media)'; HostTarget = $AppIp; Path = '/var/backups/tnl/media/latest.tar.gz'; Service = 'tnl-backup-media.service' }
    )) {
        # -L follows latest's symlink; ls -l reports the symlink itself, not the archive.
        $metadata = @(ssh -o BatchMode=yes -o ConnectTimeout=3 "root@$($backup.HostTarget)" "stat -Lc %s,%Y $($backup.Path)" 2>$null)
        $serviceState = @(ssh -o BatchMode=yes -o ConnectTimeout=3 "root@$($backup.HostTarget)" "systemctl show $($backup.Service) -p Result -p ExecMainStatus" 2>$null)
        $health = Get-BackupHealth -Metadata ($metadata -join '') -ServiceState ($serviceState -join "`n")
        $results.Add([PSCustomObject]@{
            Node = $backup.Node; Target = $backup.HostTarget; Test = [IO.Path]::GetFileName($backup.Path)
            Status = $health.Status; Detail = $health.Detail
        })
    }
} catch {
    $results.Add([PSCustomObject]@{ Node = "Backup check"; Target = "-"; Test = "ssh backup status"; Status = "FAIL"; Detail = $_.Exception.Message })
}

# Output table
$results | Format-Table -AutoSize

$allOk = ($results | Where-Object { $_.Status -ne "OK" }).Count -eq 0
if ($allOk) {
    Write-Host "[PASS] All services across the 4 LXC nodes are healthy and responding." -ForegroundColor Green
    exit 0
} else {
    Write-Host "[FAIL] One or more checks reported errors. Review table above." -ForegroundColor Red
    Write-Host "Exit code 1 indicates failure to callers (deploy.ps1 / CI)." -ForegroundColor DarkGray
    exit 1
}
