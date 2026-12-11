# BourseYar installer for Windows Server. Right-click -> Run with PowerShell.
# Asks for a password, opens the Windows firewall and starts the app automatically at every boot.
$ErrorActionPreference = 'Stop'
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""; exit
}
$dir = Split-Path -Parent $PSCommandPath
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Write-Host 'Node.js was not found. Install Node.js first (guide, step 3), then run this again.' -ForegroundColor Red; Read-Host 'Press Enter'; exit 1 }
$sec = Read-Host 'Choose a login password for the app (min 6 characters, English letters/numbers)' -AsSecureString
$pin = [Net.NetworkCredential]::new('', $sec).Password
if ($pin.Length -lt 6) { Write-Host 'Password is too short.' -ForegroundColor Red; Read-Host 'Press Enter'; exit 1 }
Write-Host ''
Write-Host '1) Direct access via IP address (simple, no HTTPS)'
Write-Host '2) Behind Caddy with HTTPS and a domain (more secure)'
$mode = Read-Host 'Choose 1 or 2'
$bind = if ($mode -eq '2') { '127.0.0.1' } else { '0.0.0.0' }
$port = 8765
$cmd = "@echo off`r`ncd /d `"$dir`"`r`nset BY_HOST=$bind`r`nset BY_PIN=$pin`r`nset PORT=$port`r`n`"$node`" server.js >> run.log 2>&1`r`n"
Set-Content -Path (Join-Path $dir 'run-server.cmd') -Value $cmd -Encoding ASCII
Remove-NetFirewallRule -DisplayName 'BourseYar' -ErrorAction SilentlyContinue
if ($mode -ne '2') { New-NetFirewallRule -DisplayName 'BourseYar' -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow | Out-Null; Write-Host "Windows firewall opened for port $port." }
Unregister-ScheduledTask -TaskName 'BourseYar' -Confirm:$false -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*server.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
$act = New-ScheduledTaskAction -Execute (Join-Path $dir 'run-server.cmd')
$trg = New-ScheduledTaskTrigger -AtStartup
$set = New-ScheduledTaskSettingsSet -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable
Register-ScheduledTask -TaskName 'BourseYar' -Action $act -Trigger $trg -Settings $set -User 'SYSTEM' -RunLevel Highest | Out-Null
Start-ScheduledTask -TaskName 'BourseYar'
Start-Sleep 4
try { $r = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$port/manifest.webmanifest"; Write-Host "App is running (HTTP $($r.StatusCode))." -ForegroundColor Green } catch { Write-Host 'The app did not start. Open run.log next to server.js to see why.' -ForegroundColor Red }
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notmatch '^(127|169)' } | Select-Object -First 1).IPAddress
if ($mode -ne '2') { Write-Host "Open from your phone: http://${ip}:$port" -ForegroundColor Cyan }
else { Write-Host 'Now install Caddy as described in the guide (step 8).' -ForegroundColor Cyan }
Read-Host 'Done. Press Enter to close'
