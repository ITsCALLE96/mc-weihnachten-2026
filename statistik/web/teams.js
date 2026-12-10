// Reiter „Teams“: Farben und kleine Texte (ohne DOM, damit testbar)

// die Chatfarben aus dem Spiel
const FARBEN = {
  dark_red: '#aa0000', red: '#ff5555', gold: '#ffaa00', yellow: '#ffff55', dark_green: '#00aa00', green: '#55ff55', aqua: '#55ffff',
  dark_aqua: '#00aaaa', dark_blue: '#0000aa', blue: '#5555ff', light_purple: '#ff55ff', dark_purple: '#aa00aa', white: '#ffffff', gray: '#aaaaaa',
};
const DUNKEL = new Set(['dark_red', 'dark_blue', 'blue', 'dark_purple']);

export function teamFarbe(name) {
  const bekannt = Object.hasOwn(FARBEN, name) ? name : 'gray';
  return { grund: FARBEN[bekannt], schrift: DUNKEL.has(bekannt) ? '#ffffff' : '#12101c' };
}

export function mitgliedText(team) {
  const n = team.mitglieder.length + team.verborgen;
  return `${n} ${n === 1 ? 'Mitglied' : 'Mitglieder'}`;
}
