# Nie zurückstufen: das End (Phase 4) öffnet inzwischen vor der Weihnachtswoche (Pascal 04.12.)
execute unless score #phase lf_phase matches 4.. run scoreboard players set #phase lf_phase 3
# Kapitel und Meldung je Spieler kommen über tick → questbuch/aktualisieren
tellraw @a {"translate":"leitfaden.phase.3.chat","fallback":"☃ Christmas week! Build whatever you like, together if you want.","color":"green","bold":true}
title @a title {"translate":"leitfaden.phase.3.titel","fallback":"Merry Christmas week","color":"green"}
