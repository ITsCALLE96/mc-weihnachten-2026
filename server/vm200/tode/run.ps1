param([switch]$Probe)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path "$d\spieler.local.txt")) { Write-Host "ABBRUCH: spieler.local.txt fehlt (je Zeile: Name UUID alt neu)"; exit 0 }
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$d\spieler.local.txt")) | ssh root@192.168.178.200 "base64 -di | ssh root@192.168.178.78 'mkdir -p /root/mcw-staging; cat > /root/mcw-staging/tode-spieler.txt'"
if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: Spielerliste nicht uebertragen"; exit 0 }
$text = (Get-Content -Raw "$d\tode-korrigieren.sh") -replace "`r",""
$b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($text))
$vor = if ($Probe) { "DRY=1 " } else { "" }
$b64 | ssh -o ServerAliveInterval=15 root@192.168.178.200 "ssh root@192.168.178.78 'base64 -di | ${vor}bash'"
exit 0
