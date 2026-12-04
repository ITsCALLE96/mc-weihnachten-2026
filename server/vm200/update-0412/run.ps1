param([switch]$Zurueck)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Zurueck) {
  # Resourcepack rp-v12 oeffentlich als GitHub-Release anlegen (Spieler laden es von dort)
  $repo = "ITsCALLE96/mc-weihnachten-2026"
  $soll = "616107ea7e5daf29472647adba137bbb8f9ebbe804bb1925528fd5138687a627"
  if ((Get-FileHash "$d\weihnachten-rp.zip" -Algorithm SHA256).Hash.ToLower() -ne $soll) { Write-Host "ABBRUCH: das Pack hat eine andere Pruefsumme"; exit 0 }
  $vorhanden = @(gh release list --repo $repo --limit 30 --json tagName --jq ".[].tagName")
  if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: gh nicht angemeldet oder keine Verbindung"; exit 0 }
  if ($vorhanden -contains "rp-v12") { Write-Host "rp-v12 gibt es schon" }
  else {
    gh release create rp-v12 "$d\weihnachten-rp.zip" --repo $repo --title "rp-v12" --notes "Questbuch: Ansprechpartner bei Problemen angepasst. Wird vom Server automatisch geladen." --latest=false
    if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: rp-v12 nicht angelegt"; exit 0 }
  }
  $antwort = gh release view rp-v12 --repo $repo --json assets | ConvertFrom-Json
  $digest = ($antwort.assets | Where-Object { $_.name -eq "weihnachten-rp.zip" }).digest
  if ($digest -ne "sha256:$soll") { Write-Host "ABBRUCH: Pruefsumme auf GitHub stimmt nicht: '$digest'"; exit 0 }
  Write-Host "ok   rp-v12 auf GitHub"
  foreach ($p in @(@("serverwahl-1.0.0.jar", "serverwahl-neu.jar"), @("update-hinweis.yml", "update-hinweis.yml"))) {
    $quelle = Join-Path $d $p[0]; $ziel = $p[1]
    [Convert]::ToBase64String([IO.File]::ReadAllBytes($quelle)) | ssh root@192.168.178.200 "base64 -di | ssh root@192.168.178.78 'mkdir -p /root/mcw-staging; cat > /root/mcw-staging/$ziel'"
    if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: $ziel nicht uebertragen"; exit 0 }
  }
}
$modus = if ($Zurueck) { "zurueck" } else { "neu" }
(Get-Content -Raw "$d\einspielen.sh") -replace "`r","" | ssh -o ServerAliveInterval=15 root@192.168.178.200 "sed '1s/^\xef\xbb\xbf//' | ssh root@192.168.178.78 'mkdir -p /root/mcw-staging; cat > /root/mcw-staging/update-0412.sh; bash /root/mcw-staging/update-0412.sh $modus'"
exit 0
