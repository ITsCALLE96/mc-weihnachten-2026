// „Updates“: was neu auf dem Server und auf der Website ist, neueste zuerst. Texte für Mitspieler.
// `erst: 'bauwerke'` = zurückgehalten, bis UPDATES_BAUWERKE=1 gesetzt ist (Forum für alle offen).
export const UPDATES = [
  { datum: '2026-12-13', punkte: [
    { titel: 'XP rottet sich zusammen', text: 'Die leuchtenden Kügelchen verschmelzen jetzt viel eifriger. Nach der Farm müsst ihr nicht mehr minutenlang wie ein Staubsauger rumstehen.' },
    { titel: 'Der Drache hat trainiert', text: 'Jeder weitere Spieler im End packt ihm jetzt 200 Leben drauf statt 100. Wer ihn nochmal beschwört: Bringt Freunde mit. Oder auch nicht.' },
    { titel: 'Bauwerke-Forum', text: 'Im Discord unter „bauwerke“ könnt ihr eure Farmen und Häuser vorzeigen: Koordinaten, Bilder, „Bedient euch“ oder „Finger weg“. Angeben ausdrücklich erlaubt.', erst: 'bauwerke' },
    { titel: 'Raten je Item', text: 'Farmen sagen jetzt, was sie pro Stunde ausspucken, mit Item-Bildchen. „Läuft ganz gut“ zählt nicht mehr als Zahl.', erst: 'bauwerke' },
    { titel: 'Die Weltkarte', text: 'Die erkundete Welt im Browser, mit Stecknadeln an den Bauwerken. Stand 13.12., sie wächst nicht von allein mit. Und ja: Man sieht auch eure Bruchbude.', erst: 'bauwerke' },
    { titel: 'Wo krieg ich …?', text: 'Eisen, Essen oder XP eintippen und sehen, welche Farm am meisten rausrückt. Unter „Bauwerke“.', erst: 'bauwerke' },
  ] },
  { datum: '2026-12-10', punkte: [
    { titel: 'Von überall nach Hause', text: '/home und /spawn gehen jetzt auch aus Nether und End. /sethome bleibt Sache der Oberwelt.' },
    { titel: 'Der Drache wächst mit', text: 'Je mehr von euch im End stehen, desto zäher ist er. Zu zwölft draufhauen ist kein Trick mehr.' },
    { titel: 'Teams 2.0', text: 'Nicht mehr alles hängt an einer Person: Die Leitung kann Mods ernennen, die einladen und aufräumen. Jede Teamfarbe gibt es nur noch einmal.' },
    { titel: 'Mehr zum Glotzen', text: 'Auf dieser Seite neu: Große Momente, der Verlauf auf der Startseite und die Teams.' },
  ] },
  { datum: '2026-12-08', punkte: [
    { titel: 'PS5 und Handy wieder drin', text: 'Das Minecraft-Update hatte euch ausgesperrt. Tür ist repariert. Verbindet euch über die Server-Adresse, nicht über eine Zahlenkolonne.' },
  ] },
  { datum: '2026-12-05', punkte: [
    { titel: 'Weihnachtsbaum zum Selberschmücken', text: 'Gibt es beim Weihnachtsmann, sobald er sich blicken lässt. Aufstellen, behängen, angeben. Höchstens drei pro Nase.' },
    { titel: 'Bestenlisten sortieren', text: 'Ihr könnt die Listen jetzt sortieren und filtern, bis ihr irgendwo vorne steht.' },
  ] },
  { datum: '2026-12-04', punkte: [
    { titel: '/event und laute Spenden', text: '/event zeigt, was noch fehlt. Jede Spende wird allen verkündet, ihr Geizhälse fallt also auf.' },
    { titel: 'Schlafen', text: 'Ein Drittel im Bett reicht, damit die Nacht verschwindet.' },
    { titel: 'Countdown in der Tab-Liste', text: 'Wann Nether und End aufgehen, steht in der Tab-Liste statt als Balken mitten im Bild.' },
  ] },
  { datum: '2026-12-03', punkte: [
    { titel: 'Schwierigkeit: Normal', text: 'Die Welt stand heimlich auf „Einfach“. Damit ist Schluss. Gern geschehen.' },
  ] },
  { datum: '2026-12-02', punkte: [
    { titel: 'Weniger Regen', text: 'Zwischen zwei Schauern liegen jetzt 90 bis 150 Minuten.' },
  ] },
  { datum: '2026-11-30', punkte: [
    { titel: '/sethome, /home, /spawn', text: 'Nie wieder verlaufen. Na ja, seltener.' },
    { titel: 'Questbuch erklärt mehr', text: 'Neuer Reiter „Server-Info“ und eine Anleitung zu jedem Vanilla-Erfolg. Fürs Modpack gab es dazu ein Update.' },
  ] },
];

// Was jemand sehen darf; die Verwaltung bekommt Zurückgehaltenes als Vorschau
export function updatesFuer({ bauwerke, admin = false }) {
  return UPDATES.map(({ datum, punkte }) => ({
    datum,
    punkte: punkte.filter((p) => !p.erst || bauwerke || admin)
      .map(({ erst, ...p }) => (erst && !bauwerke ? { ...p, vorschau: true } : p)),
  })).filter((t) => t.punkte.length);
}
