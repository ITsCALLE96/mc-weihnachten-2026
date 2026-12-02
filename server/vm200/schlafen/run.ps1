param([switch]$Probe)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
$text = (Get-Content -Raw "$d\schlafen-prozent.sh") -replace "`r",""
$b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($text))
$vor = if ($Probe) { "DRY=1 " } else { "" }
$b64 | ssh -o ServerAliveInterval=15 root@192.168.178.200 "ssh root@192.168.178.78 'base64 -di | ${vor}bash'"
exit 0
