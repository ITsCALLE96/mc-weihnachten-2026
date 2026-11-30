[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$d\serverwahl-1.0.0.jar")) | ssh root@192.168.178.200 "base64 -di | ssh root@192.168.178.78 'mkdir -p /root/mcw-staging; cat > /root/mcw-staging/serverwahl-neu.jar'"
if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: Jar nicht uebertragen"; exit 0 }
(Get-Content -Raw "$d\teleport-einspielen.sh") -replace "`r","" | ssh -o ServerAliveInterval=15 root@192.168.178.200 "sed '1s/^\xef\xbb\xbf//' | ssh root@192.168.178.78 'cat > /root/mcw-staging/teleport-einspielen.sh; bash /root/mcw-staging/teleport-einspielen.sh'"
