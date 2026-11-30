#!/bin/bash
# Neues Resourcepack rp-v8 auf Hub und SMP (laeuft auf dem Proxmox-Host). Nur wenn niemand online ist.
# Prueft zuerst den Download, stoppt SMP und Hub, setzt URL/SHA1/ID in den AMP-Einstellungen, startet beide. Proxy und Laptop bleiben.
# Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}; VM=192.168.178.78
URL=https://github.com/ITsCALLE96/mc-weihnachten-2026/releases/download/rp-v8/weihnachten-rp.zip
SHA=71cb594cbdd1cc2b4e9824002a400a0dd9e18863
ID=bd0bac16-a73a-4f92-a3fd-78157151ef70
if [ "$MODE" = zurueck ]; then
  URL=https://github.com/ITsCALLE96/mc-weihnachten-2026/releases/download/rp-v7/weihnachten-rp.zip
  SHA=0b2e48108b1f200bec1ecd2aaa128cec06614cc6
  ID=ee8f0d51-7e58-468a-a8e4-54a94fd86709
fi
ssh -o ConnectTimeout=8 root@$VM "DRY=$DRY URL=$URL SHA=$SHA ID=$ID bash -s" <<'VMEND' || echo "FEHLER - oben nachsehen"
set -u
I=/home/amp/.ampdata/instances; M=$I/MinecraftSMP01/Minecraft
amp() { su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; }
offen() { (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; }
online() { ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:'; }
n=$(online); echo "Verbindungen am Proxy: $n"
[ "$n" = 0 ] || { echo "ABBRUCH: es sind Spieler online"; exit 0; }
H=$(curl -sfL --max-time 120 "$URL" </dev/null | sha1sum | cut -c1-40)
echo "Pack-Download SHA1: $H"
[ "$H" = "$SHA" ] || { echo "ABBRUCH: Pack nicht abrufbar oder falsche Pruefsumme (erwartet $SHA). Release veroeffentlicht?"; [ "$DRY" = 1 ] || exit 0; }
for n in Hub SMP; do K=$I/Minecraft${n}01/MinecraftModule.kvp
  [ $(grep -cE '^Minecraft\.ResourcePack(URL|SHA1|ID)=' $K) = 3 ] || { echo "ABBRUCH: AMP-Einstellungen in $n anders als erwartet"; exit 0; }
done
if [ "$DRY" = 1 ]; then echo "wuerde: SMP und Hub stoppen, kvp aendern, starten"; grep -hE '^Minecraft\.ResourcePack(SHA1|ID)=' $I/Minecraft{Hub,SMP}01/MinecraftModule.kvp; exit 0; fi
[ "$(online)" = 0 ] || { echo "ABBRUCH: inzwischen ist jemand online"; exit 0; }
echo "stop SMP: $(amp -q MinecraftSMP01)"; echo "stop Hub: $(amp -q MinecraftHub01)"; sleep 15
B=/root/mcw-staging/vor-rp-$(date +%m%d-%H%M); mkdir -p $B
for n in Hub SMP; do K=$I/Minecraft${n}01/MinecraftModule.kvp; cp -p $K $B/$n.kvp
  sed -i "s|^\(Minecraft\.ResourcePackURL=\)[^\r]*|\1$URL|; s|^\(Minecraft\.ResourcePackSHA1=\)[^\r]*|\1$SHA|; s|^\(Minecraft\.ResourcePackID=\)[^\r]*|\1$ID|" $K
  chown amp:amp $K
done
echo "Sicherung der Einstellungen: $B"
echo "start Hub: $(amp -s MinecraftHub01)"; sleep 20; echo "start SMP: $(amp -s MinecraftSMP01)"
for p in 25567 25568; do for i in $(seq 48); do offen $p && break; sleep 5; done; if offen $p; then echo "Port $p ok"; else echo "FEHLER Port $p"; fi; done
for n in Hub SMP; do echo "$n: $(grep -E '^resource-pack-sha1=' $I/Minecraft${n}01/Minecraft/server.properties)  $(grep -E '^resource-pack-id=' $I/Minecraft${n}01/Minecraft/server.properties)"; done
r=""; for i in $(seq 24); do r=$(python3 /usr/local/sbin/mc-rcon.py $M/server.properties tps </dev/null 2>/dev/null) && break; sleep 5; done; echo "SMP ${r:-RCON antwortet nicht}"
echo "TEIL 2 FERTIG"
VMEND
exit 0
