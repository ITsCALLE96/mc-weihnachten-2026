param([Parameter(Mandatory=$true)][string]$Skript, [string]$Arg = "")
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
(Get-Content -Raw "$d\$Skript") -replace "`r","" | ssh -o ServerAliveInterval=15 root@192.168.178.200 "mkdir -p /root/neustart; sed '1s/^\xef\xbb\xbf//' > /root/neustart/$Skript; bash /root/neustart/$Skript $Arg"
