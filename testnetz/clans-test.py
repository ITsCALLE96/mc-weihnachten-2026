# Durchlauf Team-System 2.0 gegen den Hub im Testnetz (Hub läuft, clans: aktiv, Testkonten Notch/jeb_/Dinnerbone/Grumm).
# Aufruf: PYTHONIOENCODING=utf-8 python testnetz/clans-test.py   (räumt die Test-Clans ITA/ZETA/DEL vorher und nachher auf; fasst echte Clans nicht an)
import json, sys, time, urllib.request, urllib.error
import os
KEY=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"hub","plugins","Serverwahl","whitelist-api.key")).read().strip()
U="http://127.0.0.1:8765"
fails=0
def call(m,p,body=None):
    time.sleep(0.2)
    req=urllib.request.Request(U+p,method=m,data=None if body is None else json.dumps(body).encode(),headers={"Authorization":"Bearer "+KEY,"Content-Type":"application/json"})
    try:
        r=urllib.request.urlopen(req); return r.status,json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code,json.loads(e.read() or b"{}")
def check(name,cond,extra=""):
    global fails
    print(("OK    " if cond else "FEHLER"),name,"" if cond else extra)
    if not cond: fails+=1
A,B,C,D,ADM="444444444444444441","444444444444444442","444444444444444443","444444444444444444","999999999999999999"
for k in ("ITA","ZETA","DEL"): call("DELETE","/clans/"+k+"?admin=1&von=999999999999999999")
for d,n in ((A,"Notch"),(B,"jeb_"),(C,"Dinnerbone"),(D,"Grumm")):
    s,j=call("PUT","/whitelist/"+d,{"name":n,"edition":"java","guild":"111111111111111111"}); check("Konto "+n,s in(200,201),(s,j))
s,j=call("POST","/clans",{"von":A,"kuerzel":"ITA","name":"Test Clan","farbe":"gold"}); check("Gründung",s==201 and j["leiter"]["discord"]==A,(s,j))
role=lambda j,d:[m["rolle"] for m in j["mitglieder"] if m["discord"]==d][0]
check("Leiter-Rolle",role(j,A)=="leiter")
# einladen: Mitglied B (nach Beitritt) darf nicht, Mod darf
s,j=call("POST","/clans/ITA/einladungen",{"von":A,"an":B}); check("Leiter lädt B ein",s==200,(s,j))
s,j=call("POST","/clans/ITA/mitglieder",{"von":B}); check("B tritt bei",s==200,(s,j))
s,j=call("POST","/clans/ITA/einladungen",{"von":B,"an":C}); check("Mitglied darf nicht einladen",s==403 and j["fehler"]=="kein-recht",(s,j))
s,j=call("PUT","/clans/ITA/mods/"+B,{"von":B}); check("Mitglied kann nicht zum Mod machen",s==403 and j["fehler"]=="kein-leiter",(s,j))
s,j=call("PUT","/clans/ITA/mods/"+B,{"von":A}); check("Leiter ernennt B zum Mod",s==200 and role(j,B)=="mod",(s,j))
s,j=call("PUT","/clans/ITA/mods/"+A,{"von":A}); check("Leiter kann nicht Mod sein",s==400 and j["fehler"]=="ist-leiter",(s,j))
s,j=call("PUT","/clans/ITA/mods/"+C,{"von":A}); check("Nicht-Mitglied → kein-mitglied",s==404,(s,j))
s,j=call("POST","/clans/ITA/einladungen",{"von":B,"an":C}); check("Mod lädt C ein",s==200,(s,j))
s,j=call("POST","/clans/ITA/mitglieder",{"von":C}); check("C tritt bei",s==200,(s,j))
s,j=call("POST","/clans/ITA/einladungen",{"von":B,"an":D}); check("Mod lädt D ein",s==200,(s,j))
s,j=call("DELETE","/clans/ITA/einladungen/"+D+"?von="+B); check("Mod zieht Einladung zurück",s==200,(s,j))
# Rauswurf
s,j=call("DELETE","/clans/ITA/mitglieder/"+A+"?von="+B); check("Mod wirft Leiter nicht raus",s==403 and j["fehler"]=="kein-recht",(s,j))
s,j=call("DELETE","/clans/ITA/mitglieder/"+B+"?von="+C); check("Mitglied wirft Mod nicht raus",s==403,(s,j))
# name/farbe
s,j=call("PATCH","/clans/ITA",{"von":C,"name":"Neu Name"}); check("Mitglied darf nicht PATCH",s==403,(s,j))
s,j=call("PATCH","/clans/ITA",{"von":B,"name":"  Die   Neuen  ","farbe":"dark_aqua"}); check("Mod ändert Name+Farbe",s==200 and j["name"]=="Die Neuen" and j["farbe"]=="dark_aqua",(s,j))
s,j=call("PATCH","/clans/ITA",{"von":B,"kuerzel":"ZZZ"}); check("Mod darf Kürzel nicht",s==403,(s,j))
s,j=call("PATCH","/clans/ITA",{"von":B,"name":"Admin Gruppe"}); check("gesperrter Name",s==422,(s,j))
s,j=call("PATCH","/clans/ITA",{"von":B,"farbe":"black"}); check("ungültige Farbe",s==400 and j["fehler"]=="farbe",(s,j))
s,j=call("PATCH","/clans/ITA",{"von":B}); check("leer",s==400 and j["fehler"]=="leer",(s,j))
# Admin
s,j=call("PATCH","/clans/ITA",{"von":"abc","admin":True,"name":"Xyz"}); check("admin ohne gültige von → 400",s==400 and j["fehler"]=="von",(s,j))
s,j=call("POST","/clans/ITA/mitglieder",{"von":ADM,"an":D,"admin":True}); check("Admin nimmt D direkt auf",s==200 and any(m["discord"]==D for m in j["clan"]["mitglieder"]),(s,j))
s,j=call("POST","/clans/ITA/mitglieder",{"von":ADM,"an":"123456789012345678","admin":True}); check("Admin: unbekanntes Konto → 404 konto",s==404 and j["fehler"]=="konto",(s,j))
s,j=call("PATCH","/clans/ITA",{"von":ADM,"admin":True,"kuerzel":"ZETA","name":"Zeta Leute","farbe":"yellow"}); check("Admin Kürzel-Umzug",s==200 and j["kuerzel"]=="ZETA" and len(j["mitglieder"])==4 and j["leiter"]["discord"]==A,(s,j))
check("Rollen bleiben nach Umzug",role(j,B)=="mod" and role(j,A)=="leiter")
s,j=call("GET","/clans/ITA"); check("alte Gruppe weg",s==404,(s,j))
s,j=call("GET","/clans/von/"+C); check("Mitglied sieht ZETA",s==200 and j["clan"]["kuerzel"]=="ZETA",(s,j))
s,j=call("PATCH","/clans/ZETA",{"von":ADM,"admin":True,"kuerzel":"ADMIN"}); check("gesperrtes Kürzel",s==422,(s,j))
s,j=call("POST","/clans",{"von":D,"kuerzel":"ABC","name":"Anderes","farbe":"blue"}); check("D im Clan: Gründung → im-clan",s==409,(s,j))
# Jede Farbe nur einmal, Rot nur für Admins (ZETA ist gelb)
E="444444444444444441"
s,j=call("GET","/clans/pruefen?kuerzel=FARB&name=Farbtest&farbe=yellow"); check("pruefen: vergebene Farbe → 409 mit Besitzer",s==409 and j["fehler"]=="farbe-vergeben" and j["besitzer"]=="ZETA",(s,j))
s,j=call("GET","/clans/pruefen?kuerzel=FARB&name=Farbtest&farbe=red"); check("pruefen: Rot ist reserviert",s==409 and j["besitzer"]=="admin",(s,j))
s,j=call("GET","/clans/pruefen?kuerzel=FARB&name=Farbtest&farbe=blue"); check("pruefen: freie Farbe ok",s==200,(s,j))
s,j=call("PATCH","/clans/ZETA",{"von":ADM,"admin":True,"farbe":"red"}); check("auch Admin kann Rot nicht vergeben",s==409 and j["besitzer"]=="admin",(s,j))
s,j=call("PATCH","/clans/ZETA",{"von":A,"farbe":"yellow","name":"Zeta Leute zwei"}); check("eigene Farbe behalten ist ok",s==200 and j["farbe"]=="yellow",(s,j))
# Nachfolge: A tritt aus → B (Mod) folgt, obwohl C/D... 
s,j=call("DELETE","/clans/ZETA/mitglieder/"+A+"?von="+A); check("Leiter tritt aus → Mod B folgt",s==200 and j["neuer_leiter"]==B,(s,j))
check("Austritt gilt für alle Konten der Person (Java+Bedrock)",len(j["clan"]["mitglieder"])==3 and not [m for m in j["clan"]["mitglieder"] if m["discord"]==A],j)
s,j=call("GET","/clans/ZETA"); check("B ist Leiter, kein Mod mehr",role(j,B)=="leiter",(s,j))
# Leitung setzen durch Admin
s,j=call("PUT","/clans/ZETA/leiter",{"von":ADM,"admin":True,"an":C}); check("Admin setzt C als Leiter",s==200 and j["leiter"]["discord"]==C and role(j,B)=="mitglied",(s,j))
s,j=call("PUT","/clans/ZETA/leiter",{"von":D,"an":D}); check("Mitglied kann Leitung nicht an sich ziehen",s==403 and j["fehler"]=="kein-leiter",(s,j))
# Auflösen
s,j=call("DELETE","/clans/ZETA?von="+B); check("Nicht-Leiter kann nicht auflösen",s==403,(s,j))
s,j=call("DELETE","/clans/ZETA?admin=1"); check("admin=1 ohne von → 400",s==400,(s,j))
s,j=call("DELETE","/clans/ZETA?von="+C); check("Leiter löst auf",s==200 and j["aufgeloest"]=="ZETA",(s,j))
s,j=call("GET","/clans"); check("keine Clans mehr",s==200 and not [c for c in j["clans"] if c["kuerzel"]=="ZETA"],(s,j))
# Admin-Löschen
call("DELETE","/clans/DEL?admin=1&von="+ADM)
s,j=call("POST","/clans",{"von":B,"kuerzel":"ITA","name":"Erste Farbe","farbe":"yellow"}); check("Gründung Gelb (nach Auflösen wieder frei)",s==201,(s,j))
s,j=call("POST","/clans",{"von":A,"kuerzel":"DEL","name":"Weg damit","farbe":"yellow"}); check("zweites Gelb abgelehnt",s==409 and j["besitzer"]=="ITA",(s,j))
s,j=call("POST","/clans",{"von":A,"kuerzel":"DEL","name":"Weg damit","farbe":"red"}); check("Gründung in Rot abgelehnt",s==409 and j["besitzer"]=="admin",(s,j))
s,j=call("POST","/clans",{"von":A,"kuerzel":"DEL","name":"Weg damit","farbe":"blue"}); check("Gründung Blau",s==201,(s,j))
s,j=call("PATCH","/clans/DEL",{"von":A,"farbe":"yellow"}); check("Wechsel auf vergebene Farbe abgelehnt",s==409 and j["besitzer"]=="ITA",(s,j))
call("DELETE","/clans/DEL?admin=1&von="+ADM); call("DELETE","/clans/ITA?admin=1&von="+ADM)
s,j=call("POST","/clans",{"von":A,"kuerzel":"DEL","name":"Weg damit","farbe":"yellow"}); check("Gründung 2",s==201,(s,j))
s,j=call("DELETE","/clans/DEL?admin=1&von="+ADM); check("Admin löscht",s==200,(s,j))
print("FEHLER GESAMT:",fails); sys.exit(1 if fails else 0)
