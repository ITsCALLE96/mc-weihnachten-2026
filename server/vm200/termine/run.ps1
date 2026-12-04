param([switch]$Zurueck)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
function Send-Datei($quelle, $ziel) {
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("$d\$quelle")) | ssh root@192.168.178.200 "base64 -di | ssh root@192.168.178.78 'mkdir -p /root/mcw-staging; cat > /root/mcw-staging/$ziel'"
  if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: $quelle nicht uebertragen"; exit 0 }
}
if (-not $Zurueck) {
  # Resourcepack rp-v11 oeffentlich als GitHub-Release anlegen (Spieler laden es von dort)
  $repo = "ITsCALLE96/mc-weihnachten-2026"
  $soll = "7db322af909b40073227e4ce05611d113db77f3c39289800e937732f0ac71b25"
  if ((Get-FileHash "$d\weihnachten-rp.zip" -Algorithm SHA256).Hash.ToLower() -ne $soll) { Write-Host "ABBRUCH: das Pack hat eine andere Pruefsumme"; exit 0 }
  $vorhanden = @(gh release list --repo $repo --limit 30 --json tagName --jq ".[].tagName")
  if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: gh nicht angemeldet oder keine Verbindung"; exit 0 }
  if ($vorhanden -contains "rp-v11") { Write-Host "rp-v11 gibt es schon" }
  else {
    gh release create rp-v11 "$d\weihnachten-rp.zip" --repo $repo --title "rp-v11" --notes "Questbuch: neue Termine fuer Nether und End. Wird vom Server automatisch geladen." --latest=false
    if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: rp-v11 nicht angelegt"; exit 0 }
  }
  $antwort = gh release view rp-v11 --repo $repo --json assets | ConvertFrom-Json
  $digest = ($antwort.assets | Where-Object { $_.name -eq "weihnachten-rp.zip" }).digest
  if ($digest -ne "sha256:$soll") { Write-Host "ABBRUCH: Pruefsumme auf GitHub stimmt nicht: '$digest'"; exit 0 }
  Write-Host "ok   rp-v11 auf GitHub"
  Send-Datei "serverwahl-1.0.0.jar" "serverwahl-neu.jar"
  Send-Datei "setzen_3.mcfunction" "setzen_3-neu.mcfunction"
  Send-Datei "geyser-neu.json" "geyser-neu.json"
}
$modus = if ($Zurueck) { "zurueck" } else { "neu" }
(Get-Content -Raw "$d\einspielen.sh") -replace "`r","" | ssh -o ServerAliveInterval=15 root@192.168.178.200 "sed '1s/^\xef\xbb\xbf//' | ssh root@192.168.178.78 'cat > /root/mcw-staging/termine.sh; bash /root/mcw-staging/termine.sh $modus'"
exit 0
