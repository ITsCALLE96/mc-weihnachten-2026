# Flocken nur für Spieler in der Kuppel (Mitte 26 66 -3381). Menge = Zahl vor "normal"
execute in minecraft:overworld as @a[x=26,y=66,z=-3381,distance=..60] at @s if entity @s[y=62,dy=100] if predicate {type:"minecraft:location_check",predicate:{can_see_sky:true}} run particle minecraft:snowflake ~ ~7 ~ 7 3 7 0 35 normal @s
schedule function kuppelschnee:schnee 5t replace
