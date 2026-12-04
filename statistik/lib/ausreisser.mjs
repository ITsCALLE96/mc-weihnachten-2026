// Ausreißer-Abzeichen: Wer bei einer Liste weit weg von allen anderen liegt, bekommt ein eigenes Abzeichen mit Spruch.
// Regel: Platz 1 hat mindestens doppelt so viel wie Platz 2 und mindestens `ab` mehr (Roh-Einheit), ab drei sichtbaren Spielern.
// Dazu Schnapszahlen: genau getroffen, egal auf welchem Platz. Eingabe enthält nie ausgeblendete Spieler.
// Ton wie in titel.mjs: frech, aber lieb.
import { BESTENLISTEN } from './titel.mjs';
import { nachEinheit } from './format.mjs';

const STUNDE = 20 * 60 * 60; // Ticks
const KM = 100 * 1000; // cm

const a = (ab, abzeichen, spruch) => ({ ab, abzeichen, spruch });
export const AUSREISSER = {
  dauerzocker: a(10 * STUNDE, 'Hausmeister', '{n} auf dem Server. Wenn jemand weiß, wo der Sicherungskasten ist, dann du.'),
  diamantenbank: a(50, 'Dagobert Duck', '{n} Diamanterze. Du badest da inzwischen drin, oder?'),
  friedhof: a(10, 'Stammgast im Jenseits', '{n} Tode – der Respawn-Knopf ist schon ganz abgegriffen.'),
  abrissbirne: a(5000, 'Abrissunternehmen', '{n} Blöcke abgebaut. Das Landschaftsschutzamt hätte da ein paar Fragen.'),
  monsterjaeger: a(200, 'Endgegner', '{n} Mobs erledigt. Bei den Monstern hängt dein Steckbrief.'),
  weltenbummler: a(20 * KM, 'Vielflieger', '{n} unterwegs. Wohnst du eigentlich irgendwo?'),
  weihnachtself: a(500, 'Der echte Weihnachtsmann', '{n} Sachen gespendet. Der Bart ist nur eine Frage der Zeit.'),
  abenteurer: a(10, 'Streber', '{n} Fortschritte. Hast du heimlich die Lösungen?'),
  unsterblich: a(3, 'Stehaufmännchen', '{n} Totems verbraucht. Sterben ist einfach nicht dein Ding.'),
  kampfmaschine: a(40_000, 'Abrissfaust', '{n} Schaden ausgeteilt. Alle anderen haben anscheinend nur gewinkt.'),
  vielfrass: a(200, 'Fass ohne Boden', '{n} Mal etwas verputzt. Die Küche meldet Personalmangel.'),
  baumeister: a(3000, 'Bauamt-Albtraum', '{n} Blöcke gesetzt. Genehmigt war davon keiner.'),
  gloeckner: a(20, 'Ruhestörung', '{n} Mal gebimmelt. Das Dorf hat Ohrstöpsel bestellt.'),
  angelkoenig: a(25, 'Käpt’n Iglo', '{n} Fische. Alle anderen halten die Angel noch falsch herum.'),
  haendler: a(100, 'Großhändler', '{n} Geschäfte. Die Dorfbewohner führen dich als eigene Wirtschaftszone.'),
  elytra: a(10 * KM, 'Eigene Fluglinie', '{n} geflogen. Die anderen sehen dich nur noch von unten.'),
  sturzflieger: a(3 * KM, 'Bodenprobe', '{n} gefallen. Unten kennt man dich besser als oben.'),
  wasserratte: a(5 * KM, 'Seeungeheuer', '{n} im Wasser. Komm raus, du bist schon ganz schrumpelig.'),
  langschlaefer: a(30, 'Murmeltier', '{n} Mal ins Bett. Bist du zum Spielen hier oder zum Liegen?'),
  bauernhof: a(100, 'Arche Noah', '{n} Tiere gezüchtet. Der Stall platzt, die Nachbarn auch.'),
  truhenwuehler: a(500, 'Wo ist das Ding?', '{n} Truhen geöffnet. Beschriften wäre auch eine Idee.'),
  flummi: a(5000, 'Känguru', '{n} Sprünge. Deine Leertaste möchte mit dir reden.'),
  schatzsucher: a(16, 'Nether-Maulwurf', '{n} antiker Schrott. Lass den anderen wenigstens ein Stück.'),
  creeper: a(5, 'Creeper-Kuschelpartner', '{n} Mal vom Creeper erwischt. Das ist schon eine Beziehung.'),
  lava: a(10, 'Lava-Stammbad', '{n} Mal in der Lava. Das ist kein Whirlpool.'),
  schwerkraft: a(5, 'Fallobst', '{n} Mal zu Tode gestürzt. Geländer sind keine Schande.'),
  dorftratsch: a(200, 'Dorfzeitung', '{n} Mal beim Dorfbewohner reingeschaut. Du weißt alles über jeden.'),
  werkbank: a(100, 'Hobbykeller', '{n} Mal an der Werkbank. Stell doch ein Bett daneben.'),
  heizer: a(200, 'Brandmeister', '{n} Mal in den Ofen geguckt. Davon wird es nicht schneller gar.'),
  material: a(20, 'Stiftung Warentest', '{n} Sachen kaputtbenutzt. Dir leiht keiner mehr was.'),
  streusalz: a(2000, 'Hänsel und Gretel', '{n} Gegenstände fallen gelassen. Den Weg nach Hause findest du jetzt sicher.'),
  leisetreter: a(2 * STUNDE, 'Ninja', '{n} geschlichen. Was hast du vor?'),
  kapitaen: a(10 * KM, 'Kreuzfahrtdirektion', '{n} im Boot. Festland ist für dich nur ein Gerücht.'),
  wachkoma: a(5 * STUNDE, 'Zombiemodus', '{n} ohne Schlaf. Die Phantome kreisen schon in Schichten.'),
  wackelkontakt: a(20, 'Rein, raus, rein', '{n} Mal gegangen. Entscheid dich doch mal.'),
};

export const SCHNAPSZAHLEN = {
  69: ['69. Nice.', 'Genau {n} bei „{titel}“. Wir sagen nichts, wir grinsen nur.'],
  420: ['Ganz entspannt', 'Genau {n} bei „{titel}“. Alles sehr gechillt hier.'],
  666: ['Teufelszahl', 'Genau {n} bei „{titel}“. Es riecht plötzlich nach Schwefel.'],
  1000: ['Glatte Tausend', 'Genau {n} bei „{titel}“. Konfetti! Und jetzt nichts mehr anfassen.'],
};

// spielerAnzahl: sichtbare Spieler, rang: wertName → [{ uuid, wert }] absteigend
export function findeAusreisser(spielerAnzahl, rang) {
  const ausreisser = [];
  const schnaps = [];
  for (const d of BESTENLISTEN) {
    const liste = rang[d.wert] ?? [];
    const [erster, zweiter] = liste;
    const def = AUSREISSER[d.id];
    const zweit = zweiter?.wert ?? 0;
    if (def && erster && spielerAnzahl >= 3 && erster.wert >= 2 * zweit && erster.wert - zweit >= def.ab) {
      const text = def.spruch.replaceAll('{n}', nachEinheit(d.einheit, erster.wert));
      ausreisser.push({ id: 'ausreisser', titel: def.abzeichen, uuid: erster.uuid, liste: d.id, text });
    }
    if (d.einheit !== 'anzahl') continue;
    for (const r of liste) {
      const s = SCHNAPSZAHLEN[r.wert];
      if (s) schnaps.push({ id: 'schnaps', titel: s[0], uuid: r.uuid, liste: d.id, text: s[1].replace('{n}', nachEinheit('anzahl', r.wert)).replace('{titel}', d.titel) });
    }
  }
  return { ausreisser, schnaps };
}
