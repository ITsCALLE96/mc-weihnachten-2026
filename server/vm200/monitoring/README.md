# Lastüberwachung über das Homelab-Prometheus (Pascal 03.11.)

**Host-Teil eingespielt am 12.11.2026:** node-exporter auf `192.168.178.200:9100` mit allen Hardware-Sensoren (nouveau/GPU ausgeschlossen), Firewall nur von .120, Prometheus-Job `testlab-host` aktiv (erweiterte Fassung statt `monitoring-host200.sh`, siehe Vault-Changelog Monitoring).

**VM-200-Teil eingespielt am 12.11.2026** (Pascal hob die Zurückstellung auf; 0 Spieler online): node-exporter `.78:9100`, TickScope 2.0.1 in SMP (9101) und Hub (9102), ufw 9100–9102 nur von .120, Neustart von SMP/Hub 19:18–19:19, Prometheus-Job `minecraft-vm200` mit `up=1` für alle drei Ziele. Wegwerf-Test vorher bestanden (Paper 26.3, collection 3,2 ms). Erste Werte: SMP TPS 20,05 / MSPT avg 2,8 ms; Hub TPS 19,7 / avg 0,96 ms. Der Ablauf unten ist damit erledigt; Ausbau siehe letzter Absatz.

Prometheus läuft in LXC 105 auf pve-main (`192.168.178.120:9090`, Doku im Vault unter `62 Dienste/Infrastruktur-Dienste/Monitoring/`).
Dieser Ordner liefert nur die Ziele, die Scrape-Jobs trägt die Homelab-Seite ein.

| Ziel | Adresse | Quelle | Zugriff |
|---|---|---|---|
| node-exporter VM200 | `192.168.178.78:9100` | Debian `prometheus-node-exporter` (ohne Zusatz-Collectors) | ufw nur von .120 |
| node-exporter Host „proxmox“ | `192.168.178.200:9100` | dito | Proxmox-Firewall `host.fw` nur von .120 |
| SMP (Paper) | `192.168.178.78:9101` | TickScope 2.0.1, `server="smp"` | ufw nur von .120 |
| Hub (Paper) | `192.168.178.78:9102` | TickScope 2.0.1, `server="hub"` | ufw nur von .120 |

Velocity braucht keinen Exporter (Spieler zählen SMP und Hub).

**Plugin:** [TickScope](https://github.com/gzimbric/TickScope) 2.0.1 (GPL-3.0, keine Abhängigkeiten, keine Telemetrie, keine Spielernamen),
SHA-256 `4b789277f3a72d4b83b44a06ee3f902240d930f491e788659772c22cb9be23a8` (gleich dem GitHub-Release-Digest). Listet Paper 1.18.2–26.3;
auf 26.3 laut Autor nur gegen die API gebaut, nicht im Lauf getestet → vorher `monitoring-vm200.sh test`. Der Sammler läuft alle 100 Ticks
auf dem Hauptthread (eigene Messung `mc_collection_duration_seconds`), Abfragen laufen nie auf dem Hauptthread. Verworfen: „Prometheus
Exporter“ (Modrinth) listet nur 26.1.x.

**Metriken (TickScope):** `mc_tps{window="1m|5m|15m"}`, `mc_tick_duration_seconds{statistic="avg|min|max|p50|p95|p99"}` (Sekunden, ×1000 = MSPT),
`mc_players_online`, `mc_players_max`, `mc_player_ping_seconds`, `mc_world_entities{world}`, `mc_world_chunks{world}`, `mc_jvm_memory_used_bytes{area}`,
`mc_jvm_gc_seconds_total{gc}`, `mc_process_cpu_load_ratio`, `mc_collection_duration_seconds`, `mc_tickscope_info`. Alle mit Label `server`.
Vorlagen für Grafana und Alarme im Repo des Plugins unter `assets/`.

**Ablauf:** `monitoring-vm200.sh test` (Wegwerf-Paper, ändert live nichts) → `monitoring-vm200.sh` (node-exporter, ufw, Jar + Config in SMP/Hub)
→ `monitoring-host200.sh` auf dem Host → Neustart von SMP/Hub nur ohne Spieler (`neustart-jetzt.sh`) → `monitoring-vm200.sh pruefen`.
Ausbau: Jar und `plugins/TickScope/` löschen, `ufw delete allow proto tcp from 192.168.178.120 to any port 9100,9101,9102`, `apt purge prometheus-node-exporter`.
