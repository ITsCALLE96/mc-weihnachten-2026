[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
foreach ($paar in @(@("serverwahl-1.0.0.jar", "serverwahl-neu.jar"), @("leitfaden.tar.gz", "leitfaden-neu.tar.gz"))) {
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("$d\$($paar[0])")) | ssh root@192.168.178.200 "base64 -di | ssh root@192.168.178.78 'mkdir -p /root/mcw-staging; cat > /root/mcw-staging/$($paar[1])'"
  if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: $($paar[0]) nicht uebertragen"; exit 0 }
}
(Get-Content -Raw "$d\einspielen.sh") -replace "`r","" | ssh -o ServerAliveInterval=15 root@192.168.178.200 "sed '1s/^\xef\xbb\xbf//' | ssh root@192.168.178.78 'cat > /root/mcw-staging/einspielen.sh; bash /root/mcw-staging/einspielen.sh'"
