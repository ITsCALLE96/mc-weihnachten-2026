param([switch]$Probe)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = "ITsCALLE96/mc-weihnachten-2026"
$soll = "740858c4c72f6dcddacae82b4a7d816a80513c80317591c7b07719f5f64e041c"
$h = (Get-FileHash "$d\weihnachten-rp.zip" -Algorithm SHA256).Hash.ToLower()
if ($h -ne $soll) { Write-Host "ABBRUCH: das Pack hat eine andere Pruefsumme"; exit 0 }
Write-Host "ok   weihnachten-rp.zip"
$vorhanden = @(gh release list --repo $repo --limit 30 --json tagName --jq ".[].tagName")
if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: gh nicht angemeldet oder keine Verbindung"; exit 0 }
if ($Probe) { Write-Host "Probelauf: vorhandene Releases: $($vorhanden -join ', ')" }
elseif ($vorhanden -contains "rp-v9") { Write-Host "rp-v9 gibt es schon" }
else {
  gh release create rp-v9 "$d\weihnachten-rp.zip" --repo $repo --title "rp-v9" --notes-file "$d\notes-rp-v9.md" --latest=false
  if ($LASTEXITCODE -ne 0) { Write-Host "ABBRUCH: rp-v9 nicht angelegt"; exit 0 }
}
$tag = if ($Probe) { "rp-v8" } else { "rp-v9" }
$erwartet = if ($Probe) { "1bc4916793c4dcd3d98efa2c16d678e4ee36cfcbea26cbe0874468a6746f451b" } else { $soll }
$antwort = gh release view $tag --repo $repo --json assets | ConvertFrom-Json
$digest = ($antwort.assets | Where-Object { $_.name -eq "weihnachten-rp.zip" }).digest
if ($digest -eq "sha256:$erwartet") { Write-Host "Pruefsumme auf GitHub stimmt ($tag)"; if (-not $Probe) { Write-Host "TEIL 1 FERTIG" } }
else { Write-Host "FEHLER: Pruefsumme auf GitHub ($tag): '$digest' - nicht mit Teil 2 weitermachen" }
exit 0
