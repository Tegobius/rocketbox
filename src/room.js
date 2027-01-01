// Room rules, kept free of any platform code so they can be tested directly.
import { STAMP_IDS } from '../public/shared/stamps.js';
import { gameById } from '../public/shared/games.js';
import { CHOICE_FROM } from '../public/shared/ni-parecido.js';

export const NAME_MAX = 12;
// No vowels, so codes never spell a word. No Y for the same reason.
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_PATTERN = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/;

// An error whose message is shown to the person as written.
export class RoomError extends Error {
  constructor(code, message, { fatal = false } = {}) {
    super(message);
    this.code = code;
    this.fatal = fatal;
  }
}

export const noRoom = () =>
  new RoomError('no_room', 'No hay ninguna sala con ese código. Míralo en la pantalla grande y prueba otra vez.', { fatal: true });

export function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');
}

export function cleanText(raw, max) {
  const text = String(raw ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...text].slice(0, max).join('').trim();
}

export const cleanName = (raw) => cleanText(raw, NAME_MAX);

export const playable = (gameId) => Boolean(gameById(gameId)?.minPlayers);

export function createRoom({ code, gameId, hostToken }) {
  if (!playable(gameId)) throw new RoomError('no_game', 'Ese juego no existe.');
  return { code, gameId, hostToken, phase: 'lobby', players: [], nextId: 1, long: false };
}

const validToken = (t) => typeof t === 'string' && t.length >= 16 && t.length <= 64;

// Adds a player, or hands back the existing one when their phone reconnects.
export function join(room, { token, name }) {
  if (!validToken(token)) throw new RoomError('bad_request', 'Algo ha fallado. Recarga la página.', { fatal: true });
  const existing = room.players.find((p) => p.token === token);
  if (existing) return existing;

  if (room.phase !== 'lobby' && !room.open) {
    throw new RoomError('started', 'La partida ya va por la segunda etapa. Podrás entrar cuando termine.', { fatal: true });
  }
  const { maxPlayers } = gameById(room.gameId);
  if (room.players.length >= maxPlayers) {
    throw new RoomError('full', `La sala está llena (${maxPlayers} jugadores).`, { fatal: true });
  }
  const clean = cleanName(name);
  if (!clean) throw new RoomError('name_empty', 'Escribe tu nombre para entrar.', { fatal: true });
  if (room.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    throw new RoomError('name_taken', `Ya hay alguien que se llama ${clean}. Elige otro nombre.`, { fatal: true });
  }
  const player = { id: room.nextId++, token, name: clean, stamp: null };
  room.players.push(player);
  return player;
}

export function pickStamp(room, playerId, stamp) {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return;
  // Latecomers still choose their first stamp during the game.
  if (room.phase !== 'lobby' && player.stamp) return;
  if (stamp !== null && !STAMP_IDS.includes(stamp)) return;
  if (stamp && room.players.some((p) => p !== player && p.stamp === stamp)) {
    throw new RoomError('stamp_taken', 'Te acaban de quitar ese sello. Elige otro.');
  }
  player.stamp = stamp;
}

export function removePlayer(room, playerId) {
  if (room.phase !== 'lobby') return;
  room.players = room.players.filter((p) => p.id !== playerId);
}

// `online` is the set of player ids whose phone is connected right now.
const ready = (room, online) => room.players.filter((p) => p.stamp && online.has(p.id));

// The first player to have joined runs the game. If they drop out, it passes to the next one.
export const leader = (room, online) => ready(room, online)[0]?.id ?? null;

export function startProblem(room, online) {
  const { minPlayers } = gameById(room.gameId);
  const here = room.players.filter((p) => online.has(p.id));
  if (here.length < minPlayers) return `Hacen falta al menos ${minPlayers} jugadores`;
  const choosing = here.filter((p) => !p.stamp).length;
  if (choosing) return choosing === 1 ? 'Falta 1 jugador por elegir sello' : `Faltan ${choosing} jugadores por elegir sello`;
  return null;
}

export function start(room, online) {
  if (room.phase !== 'lobby') return;
  const problem = startProblem(room, online);
  if (problem) throw new RoomError('not_ready', problem);
  // Anyone who left before choosing a stamp has nothing to play with.
  room.players = room.players.filter((p) => p.stamp);
  room.phase = 'playing';
}

export function backToLobby(room, online) {
  room.phase = 'lobby';
  room.open = false;
  room.game = null;
  // Free the seats and stamps of anyone who didn't stay to the end.
  room.players = room.players.filter((p) => online.has(p.id));
}

// What screens are allowed to see. Tokens must never appear here.
export function publicView(room, { online, hostOnline }) {
  return {
    code: room.code,
    gameId: room.gameId,
    phase: room.phase,
    hostOnline,
    startProblem: room.phase === 'lobby' ? startProblem(room, online) : null,
    leader: leader(room, online),
    long: room.long,
    canChooseLength: ready(room, online).length >= CHOICE_FROM,
    players: room.players.map(({ id, name, stamp }) => ({ id, name, stamp, online: online.has(id) })),
  };
}
