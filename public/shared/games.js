// Every entry here becomes a box on the landing page. Boxes without `minPlayers` stay closed.
// `tape` is the box's tape colour and `peek` is the stamp that pops out of it.
export const GAMES = [
  { id: 'ni-parecido', name: 'Ni parecido', blurb: 'Escribe, dibuja y adivina', minPlayers: 4, maxPlayers: 20, tape: '#ff5a4e', peek: 'cat' },
  { id: 'game-2', name: 'Axiña', tape: '#ffd23f' },
  { id: 'game-3', name: 'Axiña', tape: '#39c98b' },
  { id: 'game-4', name: 'Axiña', tape: '#6fc3ff' },
  { id: 'game-5', name: 'Axiña', tape: '#ff9ecb' },
  { id: 'game-6', name: 'Axiña', tape: '#ffffff' },
];

export const gameById = (id) => GAMES.find((g) => g.id === id);
