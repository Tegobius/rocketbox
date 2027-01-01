// Every entry here becomes a box on the landing page.
// These are placeholders: replace `name` and `blurb` when a game is decided.
// `tape` is the box's tape colour and `peek` is the stamp that pops out of it.
export const GAMES = [
  { id: 'game-1', name: 'Game one', blurb: 'Coming soon', minPlayers: 2, maxPlayers: 8, tape: '#ff5a4e', peek: 'rocket' },
  { id: 'game-2', name: 'Game two', blurb: 'Coming soon', minPlayers: 2, maxPlayers: 8, tape: '#ffd23f', peek: 'octopus' },
  { id: 'game-3', name: 'Game three', blurb: 'Coming soon', minPlayers: 2, maxPlayers: 8, tape: '#39c98b', peek: 'ghost' },
  { id: 'game-4', name: 'Game four', blurb: 'Coming soon', minPlayers: 2, maxPlayers: 8, tape: '#6fc3ff', peek: 'robot' },
  { id: 'game-5', name: 'Game five', blurb: 'Coming soon', minPlayers: 2, maxPlayers: 8, tape: '#ff9ecb', peek: 'pizza' },
  { id: 'game-6', name: 'Game six', blurb: 'Coming soon', minPlayers: 2, maxPlayers: 8, tape: '#ffffff', peek: 'cat' },
];

export const gameById = (id) => GAMES.find((g) => g.id === id);
