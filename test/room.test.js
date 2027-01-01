import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../src/room.js';
import { GAMES } from '../public/shared/games.js';
import { STAMP_IDS, stampById } from '../public/shared/stamps.js';

const token = (n) => `token-number-${String(n).padStart(6, '0')}`;
const newRoom = () => rules.createRoom({ code: 'BCDF', gameId: 'ni-parecido', hostToken: 'host-secret' });
const fails = (code) => (error) => error.code === code;

test('codes are four unambiguous letters', () => {
  for (let i = 0; i < 200; i++) assert.match(rules.randomCode(), rules.CODE_PATTERN);
});

test('names are trimmed, cleaned and capped', () => {
  assert.equal(rules.cleanName('  Ana   Maria '), 'Ana Maria');
  assert.equal(rules.cleanName('a\u0000b\u202Ec'), 'abc');
  assert.equal(rules.cleanName('x'.repeat(40)).length, rules.NAME_MAX);
  assert.equal(rules.cleanName(undefined), '');
});

test('joining needs a name nobody else has', () => {
  const room = newRoom();
  rules.join(room, { token: token(1), name: 'Ana' });
  assert.throws(() => rules.join(room, { token: token(2), name: ' ana ' }), fails('name_taken'));
  assert.throws(() => rules.join(room, { token: token(2), name: '  ' }), fails('name_empty'));
});

test('a phone that reconnects keeps its player, even mid-game', () => {
  const room = newRoom();
  const ana = rules.join(room, { token: token(1), name: 'Ana' });
  room.phase = 'playing';
  assert.equal(rules.join(room, { token: token(1), name: 'Ana' }), ana);
  assert.equal(room.players.length, 1);
  assert.throws(() => rules.join(room, { token: token(2), name: 'Ben' }), fails('started'));
  room.open = true; // the first stage lets latecomers in
  const ben = rules.join(room, { token: token(2), name: 'Ben' });
  rules.pickStamp(room, ben.id, 'cat');
  rules.pickStamp(room, ben.id, 'egg');
  assert.equal(ben.stamp, 'cat');
});

test('a room stops accepting players when it is full', () => {
  const room = newRoom();
  for (let i = 0; i < 20; i++) rules.join(room, { token: token(i), name: `P${i}` });
  assert.throws(() => rules.join(room, { token: token(99), name: 'Late' }), fails('full'));
});

test('each stamp belongs to one player and can be swapped', () => {
  const room = newRoom();
  const a = rules.join(room, { token: token(1), name: 'Ana' });
  const b = rules.join(room, { token: token(2), name: 'Ben' });
  rules.pickStamp(room, a.id, 'cat');
  assert.throws(() => rules.pickStamp(room, b.id, 'cat'), fails('stamp_taken'));
  rules.pickStamp(room, a.id, 'ghost');
  rules.pickStamp(room, b.id, 'cat');
  rules.pickStamp(room, b.id, 'not-a-stamp');
  assert.deepEqual([a.stamp, b.stamp], ['ghost', 'cat']);
});

test('a game starts only when enough connected players have stamps', () => {
  const room = newRoom();
  const players = ['Ana', 'Ben', 'Cruz', 'Dot'].map((name, i) => rules.join(room, { token: token(i), name }));
  const all = new Set(players.map((p) => p.id));
  players.slice(0, 3).forEach((p, i) => rules.pickStamp(room, p.id, STAMP_IDS[i]));
  assert.throws(() => rules.start(room, new Set([...all].slice(0, 3))), fails('not_ready'));
  assert.throws(() => rules.start(room, all), fails('not_ready'));
  rules.pickStamp(room, players[3].id, 'egg');
  rules.start(room, all);
  assert.equal(room.phase, 'playing');
});

test('the first player leads, and the lead passes on while they are away', () => {
  const room = newRoom();
  const [a, b] = ['Ana', 'Ben'].map((name, i) => rules.join(room, { token: token(i), name }));
  rules.pickStamp(room, b.id, 'egg');
  assert.equal(rules.leader(room, new Set([a.id, b.id])), b.id);
  rules.pickStamp(room, a.id, 'cat');
  assert.equal(rules.leader(room, new Set([a.id, b.id])), a.id);
  assert.equal(rules.leader(room, new Set([b.id])), b.id);
});

test('secrets never reach the screens', () => {
  const room = newRoom();
  rules.join(room, { token: token(1), name: 'Ana' });
  const sent = JSON.stringify(rules.publicView(room, { online: new Set([1]), hostOnline: true }));
  assert.ok(!sent.includes('token') && !sent.includes('host-secret'));
});

test('closed boxes cannot be opened', () => {
  assert.throws(() => rules.createRoom({ code: 'BCDF', gameId: 'game-2', hostToken: 'x' }), fails('no_game'));
});

test('every game has enough stamps and a real one to show', () => {
  for (const game of GAMES.filter((g) => g.minPlayers)) {
    assert.ok(game.maxPlayers <= STAMP_IDS.length);
    assert.ok(stampById(game.peek));
  }
});
