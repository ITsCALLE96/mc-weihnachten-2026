// Bestenlisten, Sprüche und „Wusstest du?“-Fakten der Statistikseite.
// Ton: frech, aber lieb – gespottet wird nur über Rekorde, nie über wenig Spielzeit oder Anfänger.
//
// Werte-Schlüssel sind „kategorie:sache“ ohne „minecraft:“, z. B. „custom:play_time“, „mined:diamond_ore“.
// Ein Wert ist entweder ein Schlüssel oder eine Funktion (werte, hilfe) => Zahl.

import { nachEinheit } from './format.mjs';

export const ESSEN = [
  'apple', 'golden_apple', 'enchanted_golden_apple', 'bread', 'cookie', 'baked_potato', 'potato',
  'poisonous_potato', 'carrot', 'golden_carrot', 'beetroot', 'beetroot_soup', 'mushroom_stew', 'rabbit_stew',
  'suspicious_stew', 'cooked_beef', 'beef', 'cooked_porkchop', 'porkchop', 'cooked_chicken', 'chicken',
  'cooked_mutton', 'mutton', 'cooked_rabbit', 'rabbit', 'cooked_cod', 'cod', 'cooked_salmon', 'salmon',
  'tropical_fish', 'pufferfish', 'melon_slice', 'sweet_berries', 'glow_berries', 'pumpkin_pie', 'dried_kelp',
  'honey_bottle', 'chorus_fruit', 'rotten_flesh', 'spider_eye',
];

const summe = (werte, praefix) => {
  let s = 0;
  for (const [k, v] of Object.entries(werte)) if (k.startsWith(praefix)) s += v;
  return s;
};

export const WERT = {
  spielzeit: (w) => w['custom:play_time'] ?? 0,
  tode: (w) => w['custom:deaths'] ?? 0,
  diamanten: (w) => (w['mined:diamond_ore'] ?? 0) + (w['mined:deepslate_diamond_ore'] ?? 0),
  abgebaut: (w) => summe(w, 'mined:'),
  mobs: (w) => w['custom:mob_kills'] ?? 0,
  // alle Fortbewegungsarten außer Fallen
  strecke: (w) => {
    let s = 0;
    for (const [k, v] of Object.entries(w)) {
      if (k.startsWith('custom:') && k.endsWith('_one_cm') && k !== 'custom:fall_one_cm') s += v;
    }
    return s;
  },
  totems: (w) => w['used:totem_of_undying'] ?? 0,
  schaden: (w) => w['custom:damage_dealt'] ?? 0,
  mahlzeiten: (w) => ESSEN.reduce((s, e) => s + (w[`used:${e}`] ?? 0), 0) + (w['custom:eat_cake_slice'] ?? 0),
  glocke: (w) => w['custom:bell_ring'] ?? 0,
  fische: (w) => w['custom:fish_caught'] ?? 0,
  handel: (w) => w['custom:traded_with_villager'] ?? 0,
  gefallen: (w) => w['custom:fall_one_cm'] ?? 0,
  elytra: (w) => w['custom:aviate_one_cm'] ?? 0,
  schlaf: (w) => w['custom:sleep_in_bed'] ?? 0,
  wasser: (w) => (w['custom:swim_one_cm'] ?? 0) + (w['custom:walk_under_water_one_cm'] ?? 0) + (w['custom:walk_on_water_one_cm'] ?? 0),
  zucht: (w) => w['custom:animals_bred'] ?? 0,
  truhen: (w) => w['custom:open_chest'] ?? 0,
  spruenge: (w) => w['custom:jump'] ?? 0,
  kuchen: (w) => w['custom:eat_cake_slice'] ?? 0,
  schrott: (w) => w['mined:ancient_debris'] ?? 0,
  creeper: (w) => w['killed_by:creeper'] ?? 0,
  // aus den Todesursachen im Server-Log (lib/auswertung.mjs)
  lava: (w) => w['server:tod_lava'] ?? 0,
  sturz: (w) => w['server:tod_sturz'] ?? 0,
  // geöffnete Handelsfenster; Abschlüsse sind eine andere Einheit und werden nicht abgezogen
  dorftratsch: (w) => w['custom:talked_to_villager'] ?? 0,
  werkbank: (w) => w['custom:interact_with_crafting_table'] ?? 0,
  ofen: (w) => (w['custom:interact_with_furnace'] ?? 0) + (w['custom:interact_with_blast_furnace'] ?? 0) + (w['custom:interact_with_smoker'] ?? 0),
  zerbrochen: (w) => summe(w, 'broken:'),
  weggeworfen: (w) => summe(w, 'dropped:'),
  schleichen: (w) => w['custom:sneak_time'] ?? 0,
  boot: (w) => w['custom:boat_one_cm'] ?? 0,
  wach: (w) => w['custom:time_since_rest'] ?? 0,
  verlassen: (w) => w['custom:leave_game'] ?? 0,
  // aus lib/zusatz.mjs: Vanilla-Fortschritte ohne Rezepte, Spenden für die Weihnachtsinsel
  fortschritte: (w) => w['server:fortschritte'] ?? 0,
  spenden: (w) => w['server:spenden'] ?? 0,
  // gesetzte Blöcke: „benutzt“ zählt bei Blöcken das Platzieren; hilfe.istBlock kommt aus der Sprachdatei
  gebaut: (w, hilfe) => {
    let s = 0;
    for (const [k, v] of Object.entries(w)) if (k.startsWith('used:') && hilfe.istBlock(k.slice(5))) s += v;
    return s;
  },
};

// Einheiten zum Anzeigen: zeit = Ticks (20/s), strecke = cm, schaden = Zehntel halbe Herzen, anzahl = Stück
// Reihenfolge = Reihenfolge auf der Seite (die ersten neun wie bei CraftAttack)
export const BESTENLISTEN = [
  { id: 'dauerzocker', titel: 'Dauerzocker', unter: 'Draußen soll es übrigens auch schön sein.', wert: 'spielzeit', einheit: 'zeit', gruppe: 'haupt',
    satz: '{n} auf dem Server verbracht. Gibt es dich auch draußen?',
    zaehlt: 'Zeit auf dem Server, auch beim AFK-Stehen.' },
  { id: 'diamantenbank', titel: 'Diamantenjäger', unter: 'Wer hat, der hat', wert: 'diamanten', einheit: 'anzahl', gruppe: 'haupt',
    satz: '{n} Diamanterze abgebaut. Es glitzert verdächtig.', eins: '{n} Diamanterz abgebaut. Es glitzert verdächtig.',
    zaehlt: 'Abgebaute Diamant-Erzblöcke, nicht die Zahl der Diamanten.' },
  { id: 'friedhof', titel: 'Pechvogel', unter: 'Hier liegen sie. Immer wieder.', wert: 'tode', einheit: 'anzahl', gruppe: 'haupt',
    satz: '{n}-mal gestorben. Der Respawn-Knopf kennt dich.',
    zaehlt: 'Alle Tode, egal wodurch.' },
  { id: 'abrissbirne', titel: 'Abrissbirne', unter: 'Hier stand mal ein Berg.', wert: 'abgebaut', einheit: 'anzahl', gruppe: 'haupt',
    satz: '{n} Blöcke abgebaut. Hier stand mal Landschaft.', eins: '{n} Block abgebaut. Hier stand mal Landschaft.',
    zaehlt: 'Alle abgebauten Blöcke.' },
  { id: 'monsterjaeger', titel: 'Monsterjäger', unter: 'Die Zombies erzählen sich Geschichten über sie.', wert: 'mobs', einheit: 'anzahl', gruppe: 'haupt',
    satz: '{n} Monster und Tiere erledigt. Es wird ruhiger.', eins: '{n} Monster oder Tier erledigt. Es wird ruhiger.',
    zaehlt: 'Alle getöteten Mobs, auch Tiere.' },
  { id: 'weltenbummler', titel: 'Weltenbummler', unter: 'Stillstehen ist was für Rüstungsständer.', wert: 'strecke', einheit: 'strecke', gruppe: 'haupt',
    satz: '{n} zurückgelegt, egal wie. Sitzen ist nichts für dich.',
    zaehlt: 'Alle Wege: laufen, schwimmen, Boot, Pferd, Lore, Elytra. Fallen zählt nicht.' },
  { id: 'weihnachtself', titel: 'Weihnachtself', unter: 'Ho ho ho – und alles abgegeben.', wert: 'spenden', einheit: 'anzahl', gruppe: 'haupt',
    satz: '{n} Gegenstände für die Weihnachtsinsel gespendet. Der Schlitten wird voll.', eins: '{n} Gegenstand für die Weihnachtsinsel gespendet. Der Schlitten wird voll.',
    zaehlt: 'Gespendete Gegenstände für die Weihnachtsinsel.' },
  { id: 'abenteurer', titel: 'Abenteurer', unter: 'Das Questbuch kommt kaum hinterher.', wert: 'fortschritte', einheit: 'anzahl', gruppe: 'haupt',
    satz: '{n} Fortschritte geschafft. Das Questbuch staunt.', eins: '{n} Fortschritt geschafft. Das Questbuch staunt.',
    zaehlt: 'Geschaffte Fortschritte, ohne freigeschaltete Rezepte.' },
  { id: 'unsterblich', titel: 'Unsterblich', unter: 'Meiste Totems verbraucht', wert: 'totems', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n}-mal von einem Totem gerettet. Der Tod ist beleidigt.',
    zaehlt: 'Verbrauchte Totems der Unsterblichkeit.' },
  { id: 'kampfmaschine', titel: 'Kampfmaschine', unter: 'Meister Schaden ausgeteilt', wert: 'schaden', einheit: 'schaden', gruppe: 'mehr',
    satz: '{n} Schaden ausgeteilt. Lieber nicht anrempeln.',
    zaehlt: 'Ausgeteilter Schaden, umgerechnet in Herzen.' },
  { id: 'vielfrass', titel: 'Vielfraß', unter: 'Meiste Mahlzeiten verdrückt', wert: 'mahlzeiten', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n}-mal etwas Essbares verbraucht. Mahlzeit!',
    zaehlt: 'Gegessenes. Karotten, Kartoffeln und Beeren zählen auch beim Einpflanzen.' },
  { id: 'baumeister', titel: 'Baumeister', unter: 'Meiste Blöcke gesetzt', wert: 'gebaut', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n} Blöcke gesetzt. Es wächst was.', eins: '{n} Block gesetzt. Es wächst was.',
    zaehlt: 'Alle gesetzten Blöcke.' },
  { id: 'gloeckner', titel: 'Glöckner', unter: 'Dorfglocke im Dauereinsatz', wert: 'glocke', einheit: 'anzahl', gruppe: 'spass',
    satz: '{n}-mal eine Glocke geläutet. Alle sind jetzt wach.',
    zaehlt: 'Wie oft eine Glocke geläutet wurde.' },
  { id: 'angelkoenig', titel: 'Angelkönig', unter: 'Meiste Fische an Land gezogen', wert: 'fische', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n} Fische geangelt. Geduld hast du.', eins: '{n} Fisch geangelt. Geduld hast du.',
    zaehlt: 'Mit der Angel gefangene Fische.' },
  { id: 'haendler', titel: 'Händler', unter: 'Meiste Geschäfte mit Dorfbewohnern', wert: 'handel', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n} Geschäfte mit Dorfbewohnern gemacht. Die Smaragde klimpern.', eins: '{n} Geschäft mit Dorfbewohnern gemacht. Die Smaragde klimpern.',
    zaehlt: 'Jeder einzelne Handel mit einem Dorfbewohner.' },
  { id: 'elytra', titel: 'Elytra-Ass', unter: 'Weiteste Strecke geflogen', wert: 'elytra', einheit: 'strecke', gruppe: 'mehr',
    satz: '{n} mit der Elytra geflogen. Bitte anschnallen.',
    zaehlt: 'Mit der Elytra geflogene Strecke.' },
  { id: 'sturzflieger', titel: 'Sturzflieger', unter: 'Am tiefsten gefallen', wert: 'gefallen', einheit: 'strecke', gruppe: 'spass',
    satz: '{n} tief gefallen, alles zusammengerechnet. Abwärts kannst du.',
    zaehlt: 'Alle Fallhöhen zusammengezählt.' },
  { id: 'wasserratte', titel: 'Wasserratte', unter: 'Weiteste Strecke im Wasser', wert: 'wasser', einheit: 'strecke', gruppe: 'spass',
    satz: '{n} im Wasser unterwegs. Schon Schwimmhäute?',
    zaehlt: 'Strecke im, unter und auf dem Wasser, ohne Boot.' },
  { id: 'langschlaefer', titel: 'Langschläfer', unter: 'Am häufigsten ins Bett', wert: 'schlaf', einheit: 'anzahl', gruppe: 'spass',
    satz: '{n}-mal ins Bett gelegt. Ausgeschlafen siehst du trotzdem nicht aus.',
    zaehlt: 'Wie oft du dich in ein Bett gelegt hast.' },
  { id: 'bauernhof', titel: 'Bauernhof', unter: 'Meiste Tiere gezüchtet', wert: 'zucht', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n} Tiere gezüchtet. Es wird eng auf der Weide.', eins: '{n} Tier gezüchtet. Es wird eng auf der Weide.',
    zaehlt: 'Gezüchtete Tiere.' },
  { id: 'truhenwuehler', titel: 'Truhenwühler', unter: 'Meiste Truhen geöffnet', wert: 'truhen', einheit: 'anzahl', gruppe: 'spass',
    satz: '{n}-mal eine Truhe geöffnet. Wo war das Ding gleich?',
    zaehlt: 'Wie oft eine Truhe geöffnet wurde.' },
  { id: 'flummi', titel: 'Flummi', unter: 'Meiste Sprünge', wert: 'spruenge', einheit: 'anzahl', gruppe: 'spass',
    satz: '{n}-mal gesprungen. Laufen wäre auch gegangen.',
    zaehlt: 'Alle Sprünge.' },
  { id: 'schatzsucher', titel: 'Schatzsucher', unter: 'Meiste Antiken Schrott gefunden', wert: 'schrott', einheit: 'anzahl', gruppe: 'mehr',
    satz: '{n}-mal antiken Schrott abgebaut. Netherit rückt näher.',
    zaehlt: 'Abgebauter antiker Schrott aus dem Nether.' },
  { id: 'creeper', titel: 'Creeper-Magnet', unter: 'Von Creepern erwischt', wert: 'creeper', einheit: 'anzahl', gruppe: 'spass', spruch: 'Die wollten nur kuscheln. Sehr laut.',
    satz: '{n}-mal von einem Creeper in die Luft gejagt. Die wollten nur kuscheln.',
    zaehlt: 'Tode durch Creeper.' },
  { id: 'lava', titel: 'Lava-Sommelier', unter: 'Tode in Lava', wert: 'lava', einheit: 'anzahl', gruppe: 'spass', spruch: 'Hat wieder probiert. Immer noch heiß.',
    satz: '{n}-mal in der Lava gestorben. Immer noch heiß.',
    zaehlt: 'Tode in Lava, aus den Todesmeldungen des Servers.' },
  { id: 'schwerkraft', titel: 'Schwerkraft-Tester', unter: 'Tode durch Sturz', wert: 'sturz', einheit: 'anzahl', gruppe: 'spass', spruch: 'Die Physik funktioniert. Danke fürs Prüfen.',
    satz: '{n}-mal zu Tode gestürzt. Die Physik funktioniert.',
    zaehlt: 'Tode durch Sturz, aus den Todesmeldungen des Servers.' },
  { id: 'dorftratsch', titel: 'Dorftratsch', unter: 'Dorfbewohner angesprochen', wert: 'dorftratsch', einheit: 'anzahl', gruppe: 'spass', spruch: 'Man kennt sich im Dorf.',
    satz: '{n}-mal das Handelsfenster eines Dorfbewohners geöffnet. Man kennt sich.',
    zaehlt: 'Wie oft du das Handelsfenster eines Dorfbewohners geöffnet hast, mit oder ohne Handel.' },
  { id: 'werkbank', titel: 'Werkbank-Stammgast', unter: 'Werkbank benutzt', wert: 'werkbank', einheit: 'anzahl', gruppe: 'spass', spruch: 'Die Werkbank kennt schon den Vornamen.',
    satz: '{n}-mal die Werkbank geöffnet. Sie kennt deinen Vornamen.',
    zaehlt: 'Wie oft eine Werkbank geöffnet wurde.' },
  { id: 'heizer', titel: 'Heizer vom Dienst', unter: 'Öfen benutzt', wert: 'ofen', einheit: 'anzahl', gruppe: 'spass', spruch: 'Irgendwo schmilzt immer was.',
    satz: '{n}-mal in einen Ofen geschaut. Irgendwas schmilzt immer.',
    zaehlt: 'Wie oft Ofen, Schmelzofen oder Räucherofen geöffnet wurden.' },
  { id: 'material', titel: 'Materialprüfer', unter: 'Zerbrochene Werkzeuge', wert: 'zerbrochen', einheit: 'anzahl', gruppe: 'spass', spruch: 'Hält nicht ewig. Jetzt wissen wir, wie lange.',
    satz: '{n} Werkzeuge, Waffen oder Rüstungsteile verschlissen. Nichts hält ewig.', eins: '{n} Werkzeug, Waffe oder Rüstungsteil verschlissen. Nichts hält ewig.',
    zaehlt: 'Durch Benutzung kaputtgegangene Werkzeuge, Waffen und Rüstung.' },
  { id: 'streusalz', titel: 'Krümelspur', unter: 'Fallen gelassene Gegenstände', wert: 'weggeworfen', einheit: 'anzahl', gruppe: 'spass', spruch: 'Der Boden ist auch eine Kiste.',
    satz: '{n} Gegenstände auf den Boden geworfen. Der Boden ist auch eine Kiste.', eins: '{n} Gegenstand auf den Boden geworfen. Der Boden ist auch eine Kiste.',
    zaehlt: 'Fallen gelassene oder weggeworfene Gegenstände.' },
  { id: 'leisetreter', titel: 'Leisetreter', unter: 'Zeit im Schleichen', wert: 'schleichen', einheit: 'zeit', gruppe: 'spass', spruch: 'Keiner hat was gehört. Verdächtig.',
    satz: '{n} geschlichen. Verdächtig.',
    zaehlt: 'Zeit, die du geduckt warst.' },
  { id: 'kapitaen', titel: 'Kapitän', unter: 'Weiteste Strecke im Boot', wert: 'boot', einheit: 'strecke', gruppe: 'spass', spruch: 'Land in Sicht? Unerwünscht.',
    satz: '{n} mit dem Boot gefahren. Ahoi!',
    zaehlt: 'Im Boot zurückgelegte Strecke.' },
  { id: 'wachkoma', titel: 'Nachteule', unter: 'Spielzeit seit dem letzten Schlaf oder Tod', wert: 'wach', einheit: 'zeit', gruppe: 'spass', spruch: 'Die Phantome haben schon reserviert.',
    satz: 'Seit {n} Spielzeit nicht geschlafen. Die Phantome warten schon.',
    zaehlt: 'Spielzeit seit dem letzten Schlaf oder Tod. Ändert sich laufend.' },
  { id: 'wackelkontakt', titel: 'Drehtür', unter: 'Server verlassen', wert: 'verlassen', einheit: 'anzahl', gruppe: 'spass', spruch: 'Nur kurz weg. Zum wiederholten Mal.',
    satz: '{n}-mal den Server verlassen (auch Richtung Hub). Bis gleich!',
    zaehlt: 'Jedes Verlassen des Servers, auch Wechsel in den Hub und Verbindungsabbrüche.' },
];

// Sprüche nach Schwellen (Wert in Roh-Einheit). Es gilt die höchste erreichte Schwelle.
// {n} = formatierter Wert. Nur Rekord-Spott, keine Witze über niedrige Werte.
const STUNDE = 20 * 60 * 60;
const KM = 100 * 1000;
export const SPRUECHE = {
  spielzeit: [
    [10 * STUNDE, '{n} gespielt – das ist schon kein Hobby mehr, das ist ein Nebenjob.'],
    [50 * STUNDE, '{n} gespielt. Die Familie hat eine Vermisstenanzeige aufgegeben.'],
    [150 * STUNDE, '{n} gespielt. Ab hier zahlt man eigentlich Miete auf dem Server.'],
  ],
  tode: [
    [10, '{n} Mal gestorben – der Friedhof hat eine Stammkundenkarte ausgestellt.'],
    [50, '{n} Tode. Der Respawn-Knopf ist schon ganz abgegriffen.'],
    [150, '{n} Tode. Ein eigener Friedhof wurde beantragt.'],
  ],
  diamanten: [
    [20, '{n} Diamanterze abgebaut – irgendwer muss ja die Wirtschaft ankurbeln.'],
    [100, '{n} Diamanterze. Die Bank fragt nach Anlagetipps.'],
    [300, '{n} Diamanterze. Der Rest des Servers schürft offiziell nur noch Stein.'],
  ],
  abgebaut: [
    [5000, '{n} Blöcke abgebaut – die Spitzhacke hat Überstunden angemeldet.'],
    [50000, '{n} Blöcke abgebaut. Die Welt hat jetzt deutlich mehr Löcher.'],
    [200000, '{n} Blöcke. Geologen sprechen von einer neuen Erdepoche.'],
  ],
  mobs: [
    [100, '{n} Mobs erledigt – die Zombies erzählen sich Gruselgeschichten über dich.'],
    [1000, '{n} Mobs erledigt. Creeper explodieren inzwischen vorsorglich woanders.'],
  ],
  strecke: [
    [50 * KM, '{n} unterwegs – einmal quer durchs Ruhrgebiet, nur mit mehr Creepern.'],
    [500 * KM, '{n} zurückgelegt. Das ist Berlin–München, zu Fuß, in Klötzchen.'],
    [2000 * KM, '{n} zurückgelegt. Die Schuhe wurden bereits dreimal neu besohlt.'],
  ],
  totems: [
    [1, '{n} Totem verbraucht – einmal dem Tod von der Schippe gesprungen.'],
    [5, '{n} Totems verbraucht. Der Tod hat langsam keine Lust mehr.'],
  ],
  mahlzeiten: [
    [200, '{n} Mahlzeiten verdrückt – das Hungerbalken-Problem ist gelöst.'],
    [1000, '{n} Mahlzeiten. Die Kühe auf dem Server haben eine Gewerkschaft gegründet.'],
  ],
  glocke: [
    [50, '{n} Mal die Glocke geläutet – im Dorf ist an Schlaf nicht mehr zu denken.'],
    [500, '{n} Mal die Glocke geläutet. Die Dorfbewohner haben gekündigt.'],
  ],
  fische: [
    [50, '{n} Fische geangelt – Petri Heil, aber bitte auch mal wieder Bergbau.'],
    [300, '{n} Fische. Im Ozean wird es langsam leer.'],
  ],
  handel: [
    [50, '{n} Geschäfte mit Dorfbewohnern – die Smaragde fließen.'],
    [500, '{n} Geschäfte. Die Dorfbewohner nennen dich nur noch „Chef“.'],
  ],
  elytra: [
    [10 * KM, '{n} mit der Elytra geflogen – Lufthansa hat angefragt.'],
    [100 * KM, '{n} in der Luft. Bodenkontakt nur noch zum Tanken.'],
  ],
  gefallen: [
    [2 * KM, '{n} gefallen – die Schwerkraft grüßt freundlich.'],
    [10 * KM, '{n} im freien Fall. Der Boden kennt dich schon persönlich.'],
  ],
  wasser: [
    [5 * KM, '{n} im Wasser – zur Hälfte Fisch.'],
    [30 * KM, '{n} geschwommen. Kiemen sind beantragt.'],
  ],
  schlaf: [
    [30, '{n} Mal ins Bett – Phantome kennen dich nur vom Hörensagen.'],
    [150, '{n} Mal geschlafen. Der Wecker ist dein Endgegner.'],
  ],
  zucht: [
    [100, '{n} Tiere gezüchtet – Bauer sucht Frau, Server sucht Platz.'],
    [500, '{n} Tiere. Die Weide ist offiziell eine Großstadt.'],
  ],
  truhen: [
    [500, '{n} Truhen geöffnet – Ordnung ist das halbe Leben, die andere Hälfte ist Suchen.'],
    [3000, '{n} Truhen geöffnet. Irgendwo ist das Item bestimmt.'],
  ],
  spruenge: [
    [5000, '{n} Sprünge – Hüpfen spart keine Zeit, aber es macht Spaß.'],
    [30000, '{n} Sprünge. Die Knie haben eine Pause beantragt.'],
  ],
  kuchen: [
    [20, '{n} Stück Kuchen – jeder Tag ist ein Geburtstag.'],
  ],
  schrott: [
    [16, '{n} Antiker Schrott – das Netherit-Set ist so gut wie fertig.'],
    [64, '{n} Antiker Schrott. Der Nether hat Löcher wie ein Schweizer Käse.'],
  ],
  spenden: [
    [100, '{n} Sachen gespendet – der Weihnachtsmann hat schon eine Dankeskarte geschrieben.'],
    [1000, '{n} Sachen gespendet. Die Weihnachtsinsel trägt deinen Namen, zumindest inoffiziell.'],
  ],
  fortschritte: [
    [30, '{n} Fortschritte – das Questbuch kommt kaum hinterher.'],
    [80, '{n} Fortschritte. Minecraft hat offiziell nichts mehr, was es dir beibringen kann.'],
  ],
  gebaut: [
    [5000, '{n} Blöcke gesetzt – hier entsteht was Großes.'],
    [50000, '{n} Blöcke gesetzt. Der Bauantrag kam erst hinterher.'],
  ],
};

// Platz 1 einer Bestenliste bekommt immer einen verständlichen Satz (Zahl, was gezählt wurde, Spruch),
// auch unter allen Schwellen. d.eins ist die Einzahl bei genau 1.
export function platzEinsText(d, wert) {
  const satz = d.einheit === 'anzahl' && wert === 1 && d.eins ? d.eins : d.satz;
  return satz.replaceAll('{n}', nachEinheit(d.einheit, wert));
}

// „Wusstest du?“-Fakten. Jede Funktion bekommt { gesamt, spieler, fmt } und liefert Text oder null.
// gesamt: Summen über alle sichtbaren Spieler je WERT-Name, spieler: [{ name, w: { WERT-Name: Zahl } }]
// fmt: { zeit(roh), strecke(roh), anzahl(n) }
const bester = (spieler, wert) => spieler.reduce((b, s) => (s.w[wert] > (b?.w[wert] ?? 0) ? s : b), null);
export const FAKTEN = [
  // ein Sprung ist etwa 1,25 m hoch
  ({ gesamt, fmt }) => gesamt.spruenge >= 1000
    ? `Zusammen ${fmt.anzahl(gesamt.spruenge)}-mal gesprungen. Aufeinandergestapelt rund ${fmt.anzahl(Math.round(gesamt.spruenge * 1.25 / 1000))} km hoch.` : null,
  ({ gesamt, fmt }) => gesamt.truhen > 0 ? `${fmt.anzahl(gesamt.truhen)} Truhen geöffnet. Gefunden wurde trotzdem nichts.` : null,
  ({ gesamt, fmt }) => gesamt.tode > 0 && gesamt.mobs > gesamt.tode * 2
    ? `${fmt.anzahl(gesamt.tode)} Tode bei ${fmt.anzahl(gesamt.mobs)} besiegten Mobs. Die Monster führen nicht.` : null,
  ({ gesamt, fmt }) => gesamt.strecke >= 585 * KM
    ? `Zusammen seid ihr ${fmt.strecke(gesamt.strecke)} unterwegs gewesen – weiter als von Berlin nach München.`
    : gesamt.strecke > 0 ? `Zusammen seid ihr ${fmt.strecke(gesamt.strecke)} unterwegs gewesen.` : null,
  ({ gesamt, fmt }) => gesamt.spielzeit > 0
    ? `Alle zusammen habt ihr ${fmt.zeit(gesamt.spielzeit)} gespielt – das sind ${fmt.anzahl(Math.round(gesamt.spielzeit / (20 * 60 * 60 * 24)))} Tage am Stück.`
    : null,
  ({ gesamt, fmt }) => gesamt.tode > 0 ? `Auf dem Server wurde ${fmt.anzahl(gesamt.tode)} Mal gestorben. Ruhet in Frieden.` : null,
  ({ spieler, fmt }) => {
    const b = bester(spieler, 'glocke');
    return b ? `${b.name} hat die Dorfglocke ${fmt.anzahl(b.w.glocke)} Mal geläutet. Die Nachbarn sind informiert.` : null;
  },
  ({ spieler, fmt }) => {
    const b = bester(spieler, 'truhen');
    return b ? `${b.name} hat ${fmt.anzahl(b.w.truhen)} Truhen geöffnet – ob das gesuchte Item je gefunden wurde, ist unklar.` : null;
  },
  ({ gesamt, fmt }) => gesamt.diamanten > 0 ? `Insgesamt wurden ${fmt.anzahl(gesamt.diamanten)} Diamanten abgebaut.` : null,
  ({ gesamt, fmt }) => gesamt.mahlzeiten > 0 ? `Ihr habt zusammen ${fmt.anzahl(gesamt.mahlzeiten)} Mahlzeiten gegessen. Guten Appetit!` : null,
  ({ spieler, fmt }) => {
    const b = bester(spieler, 'spruenge');
    return b ? `${b.name} ist ${fmt.anzahl(b.w.spruenge)} Mal gesprungen. Gehen wäre auch gegangen.` : null;
  },
  ({ gesamt, fmt }) => gesamt.abgebaut > 0
    ? `${fmt.anzahl(gesamt.abgebaut)} abgebaute Blöcke – damit könnte man ${fmt.anzahl(Math.floor(gesamt.abgebaut / 64))} volle Stapel füllen.`
    : null,
  ({ gesamt, fmt }) => gesamt.fische > 0 ? `${fmt.anzahl(gesamt.fische)} Fische wurden geangelt. Der Ozean fühlt sich beobachtet.` : null,
];
