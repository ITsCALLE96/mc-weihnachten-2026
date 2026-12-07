// „Was wir alle zusammen geschafft haben“: Server-Summen mit frechem Vergleich.
// Eingabe sind alle Mitzählenden, auch Ausgeblendete ohne Namen. Dass sich ihr Anteil bei wenigen aus „Summe minus
// sichtbare Werte“ ausrechnen lässt, ist bewusst in Kauf genommen (Entscheidung 07.12.).
import { anzahl, strecke, zeit } from './format.mjs';

// Luftlinie in km, aufsteigend
const REISEN = [
  [290, 'Hamburg–Berlin'], [610, 'Hamburg–München'], [1180, 'Berlin–Rom'], [2890, 'Berlin–Kairo'],
  [6390, 'Berlin–New York'], [40_075, 'um die ganze Erde'],
];
const mal = (n) => (n >= 2 ? `${anzahl(n)}-mal` : 'Einmal');
const ganz = Math.floor;
const komma = (x) => x.toFixed(1).replace('.', ',');

function reise(cm) {
  const km = cm / 100_000;
  const ziel = [...REISEN].reverse().find(([d]) => km >= d);
  if (!ziel) return 'Noch nicht mal Hamburg–Berlin. Bewegt euch!';
  return `${mal(ganz(km / ziel[0]))} ${ziel[1]} gelatscht. Postkarten kamen keine.`;
}

// [id, Titel, Wert(w, werte-Summe), Anzeige, Vergleich]
const SUMMEN = [
  ['hergestellt', 'Dinge hergestellt', (s) => s.hergestellt, anzahl,
    (n) => (n >= 3456 ? `Das füllt ${anzahl(ganz(n / 3456))} volle Doppelkisten. Sortieren will die keiner.` : 'Noch passt alles in eine Doppelkiste. Fleißiger werden!')],
  ['handel', 'Geschäfte mit Dorfbewohnern', (s) => s.handel, anzahl, () => 'Die Inflation im Dorf ist hausgemacht.'],
  ['strecke', 'Strecke zurückgelegt', (s) => s.strecke, strecke, reise],
  ['abgebaut', 'Blöcke abgebaut', (s) => s.abgebaut, anzahl,
    (n) => (n >= 2500 ? `Damit wären ${anzahl(ganz(n / 2500))} olympische Schwimmbecken leer gebuddelt.` : 'Ein Planschbecken ist schon ausgehoben.')],
  ['gebaut', 'Blöcke platziert', (s) => s.gebaut, anzahl,
    (n) => (n >= 1000 ? `Hintereinander eine ${komma(n / 1000)} km lange Mauer. Genehmigt hat die niemand.` : 'Ein Gartenzaun ist es schon.')],
  ['spielzeit', 'zusammen gespielt', (s) => s.spielzeit, zeit,
    (n) => (n >= 11 * 72_000 ? `Zeit für ${mal(ganz(n / (11 * 72_000)))} alle „Herr der Ringe“-Filme. Ihr habt richtig gewählt. Vermutlich.` : 'Ein Filmabend ist das schon.')],
  ['spruenge', 'Sprünge', (s) => s.spruenge, anzahl,
    (n) => (n * 1.25 >= 8849 ? `Gestapelt ${anzahl(n * 1.25 / 1000)} km hoch. Der Mount Everest guckt neidisch.` : 'Gestapelt noch unter dem Mount Everest. Hüpft!')],
  ['mahlzeiten', 'Mahlzeiten', (s) => s.mahlzeiten, anzahl,
    (n) => (n >= 90 ? `Bei drei am Tag reicht das ${anzahl(ganz(n / 3))} Tage. Und ihr habt schon wieder Hunger.` : 'Das war höchstens ein Snack.')],
  ['truhen', 'Truhen geöffnet', (s) => s.truhen, anzahl, () => 'Und trotzdem sucht irgendwer noch sein Zeug.'],
  ['schaden', 'Schaden ausgeteilt', (s) => s.schaden, (n) => `${anzahl(n / 20)} Herzen`,
    (n) => (n >= 200 ? `Das sind ${anzahl(ganz(n / 200))} komplette Lebensleisten. Friedlich ist anders.` : 'Noch ganz sanft unterwegs.')],
  ['spenden', 'für die Weihnachtsinsel gespendet', (s) => s.spenden, anzahl,
    (n) => (n >= 64 ? `${anzahl(ganz(n / 64))} volle Stapel. Der Weihnachtsmann braucht einen größeren Schlitten.` : 'Der Schlitten ist noch verdächtig leer.')],
  ['tode', 'Tode', (s) => s.tode, anzahl,
    (n) => (n >= 11 ? `Genug für ${anzahl(ganz(n / 11))} Fußballmannschaften im Jenseits. Anpfiff!` : 'Erstaunlich lebendig, dieser Haufen.')],
];

// gesamt: Summen je WERT-Name, spieler: [{ werte }] (alle Mitzählenden)
export function baueZusammen(gesamt, spieler) {
  let hergestellt = 0;
  for (const s of spieler) for (const [k, v] of Object.entries(s.werte)) if (k.startsWith('crafted:')) hergestellt += v;
  const summen = { ...gesamt, hergestellt };
  return SUMMEN.map(([id, titel, wert, zeige, vergleich]) => ({ id, titel, n: wert(summen) ?? 0, zeige, vergleich }))
    .filter((z) => z.n > 0)
    .map(({ id, titel, n, zeige, vergleich }) => ({ id, titel, zahl: zeige(n), text: vergleich(n) }));
}
