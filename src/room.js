// Room rules, kept free of any platform code so they can be tested directly.
import { STAMP_IDS } from '../public/shared/stamps.js';
import { gameById } from '../public/shared/games.js';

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
  new RoomError('no_room', 'No room has that code. Check the big screen and try again.', { fatal: true });

export function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');
}

export function cleanName(raw) {
  const name = String(raw ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...name].slice(0, NAME_MAX).join('').trim();
}

export function createRoom({ code, gameId, hostToken }) {
  if (!gameById(gameId)) throw new RoomError('no_game', 'That game does not exist.');
  return { code, gameId, hostToken, phase: 'lobby', players: [], nextId: 1 };
}

const validToken = (t) => typeof t === 'string' && t.length >= 16 && t.length <= 64;

// Adds a player, or hands back the existing one when their phone reconnects.
export function join(room, { token, name }) {
  if (!validToken(token)) throw new RoomError('bad_request', 'Something went wrong. Reload the page.', { fatal: true });
  const existing = room.players.find((p) => p.token === token);
  if (existing) return existing;

  if (room.phase !== 'lobby') {
    throw new RoomError('started', 'This game has already started. Wait for the next round.', { fatal: true });
  }
  const { maxPlayers } = gameById(room.gameId);
  if (room.players.length >= maxPlayers) {
    throw new RoomError('full', `This room is full (${maxPlayers} players).`, { fatal: true });
  }
  const clean = cleanName(name);
  if (!clean) throw new RoomError('name_empty', 'Type a name to join.', { fatal: true });
  if (room.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    throw new RoomError('name_taken', `Someone is already called ${clean}. Pick another name.`, { fatal: true });
  }
  const player = { id: room.nextId++, token, name: clean, stamp: null };
  room.players.push(player);
  return player;
}

export function pickStamp(room, playerId, stamp) {
  const player = room.players.find((p) => p.id === playerId);
  if (!player || room.phase !== 'lobby') return;
  if (stamp !== null && !STAMP_IDS.includes(stamp)) return;
  if (stamp && room.players.some((p) => p !== player && p.stamp === stamp)) {
    throw new RoomError('stamp_taken', 'Someone just took that stamp. Pick another one.');
  }
  player.stamp = stamp;
}

export function removePlayer(room, playerId) {
  room.players = room.players.filter((p) => p.id !== playerId);
}

// `online` is the set of player ids whose phone is connected right now.
export function startProblem(room, online) {
  const { minPlayers } = gameById(room.gameId);
  const here = room.players.filter((p) => online.has(p.id));
  if (here.length < minPlayers) return `Waiting for at least ${minPlayers} players`;
  const choosing = here.filter((p) => !p.stamp).length;
  if (choosing) return choosing === 1 ? '1 player is choosing a stamp' : `${choosing} players are choosing a stamp`;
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

export function backToLobby(room) {
  room.phase = 'lobby';
}

// What screens are allowed to see. Tokens must never appear here.
export function publicView(room, { online, hostOnline }) {
  return {
    code: room.code,
    gameId: room.gameId,
    phase: room.phase,
    hostOnline,
    startProblem: room.phase === 'lobby' ? startProblem(room, online) : null,
    players: room.players.map(({ id, name, stamp }) => ({ id, name, stamp, online: online.has(id) })),
  };
}
