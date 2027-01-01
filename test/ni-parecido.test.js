import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../src/room.js';
import * as game from '../src/ni-parecido/game.js';
import { compare } from '../src/ni-parecido/match.js';
import { CATEGORIES, TITLES } from '../src/ni-parecido/titles.js';
import { roundsFor } from '../public/shared/ni-parecido.js';
import { STAMP_IDS } from '../public/shared/stamps.js';

const LINE = [[10, 10, 500, 500]];

// A room with `n` players and a clock the test controls.
function start(n, { long = true, random = Math.random } = {}) {
  const room = rules.createRoom({ code: 'BCDF', gameId: 'ni-parecido', hostToken: 'host-secret' });
  room.long = long;
  const ctx = { now: 0, online: new Set(), hostOnline: true, random, scale: 1 };
  const add = (i) => {
    const p = rules.join(room, { token: `token-number-${String(i).padStart(6, '0')}`, name: `J${i}` });
    rules.pickStamp(room, p.id, STAMP_IDS[i]);
    ctx.online.add(p.id);
    return p.id;
  };
  const ids = Array.from({ length: n }, (_, i) => add(i));
  rules.start(room, ctx.online);
  game.begin(room, ctx);
  const say = (id, msg) => {
    const result = game.message(room, id, { turn: room.game.turn, ...msg }, ctx);
    game.tick(room, ctx);
    return result;
  };
  // Lets the clock run until the game moves on.
  const wait = () => {
    const { turn } = room.game;
    while (room.game.turn === turn) {
      const at = game.wakeAt(room, ctx);
      assert.ok(at !== null, `stuck in ${room.game.phase}`);
      ctx.now = Math.max(ctx.now, at);
      game.tick(room, ctx);
    }
  };
  const until = (...phases) => {
    for (let i = 0; !phases.includes(room.game.phase); i++) {
      assert.ok(i < 2000, `never reached ${phases}`);
      wait();
    }
  };
  // Everybody answers the current round with `answer(id, prompt)`.
  const round = (answer = (id, prompt) => prompt ?? `Título ${id}`) => {
    const { phase, turn } = room.game;
    for (const id of [...room.game.order]) {
      const { prompt, skip } = game.privateView(room, id);
      if (skip || room.game.turn !== turn) continue;
      if (phase === 'draw') say(id, { type: 'draw', strokes: LINE, done: true });
      else say(id, { type: 'text', text: answer(id, prompt), done: true });
    }
  };
  return { room, ctx, ids, add, say, wait, until, round };
}

const currentThread = (g) => g.threads[g.thread].items;

test('round counts: even, and never more than the other players', () => {
  const counts = (long) => [4, 5, 6, 7, 8, 9, 20].map((n) => roundsFor(n, long));
  assert.deepEqual(counts(true), [2, 4, 4, 6, 6, 8, 8]);
  assert.deepEqual(counts(false), [2, 4, 4, 6, 6, 6, 6]);
});

test('for 4 to 20 players, nobody handles a thread twice and everyone has a turn every round', () => {
  for (let n = 4; n <= 20; n++) {
    const { room, until, round } = start(n);
    until('title');
    while (['title', 'draw', 'guess'].includes(room.game.phase)) round();
    assert.equal(room.game.threads.length, n);
    for (const { items } of room.game.threads) {
      assert.equal(items.length, roundsFor(n, true) + 1);
      assert.equal(items.at(-1).kind, 'guess');
      assert.equal(new Set(items.map((i) => i.by)).size, items.length);
    }
    for (let step = 0; step <= room.game.rounds; step++) {
      assert.equal(new Set(room.game.threads.map((t) => t.items[step].by)).size, n);
    }
  }
});

test('a whole game with no answers at all still ends', () => {
  const { room, until } = start(5);
  until('final');
  assert.equal(room.game.stage, 2);
  assert.ok(game.publicView(room, { now: 0, online: new Set(), hostOnline: true }).scores.every((s) => s.points === 0));
});

test('a perfect thread pays the drawer, the guesser and the writer', () => {
  const { room, ctx, until, round } = start(4);
  until('title');
  const titles = new Map();
  round((id) => { titles.set(id, `Palabra${'abcdefgh'[id]}`.repeat(1 + id)); return titles.get(id); });
  round();
  const texts = new Map(room.game.threads.map((t) => [t.items[1].drawing, t.items[0].text]));
  round((id, drawing) => texts.get(drawing));
  until('scores');
  const { scores } = game.publicView(room, ctx);
  assert.deepEqual(scores.map((s) => s.points), [3, 3, 3, 3]);
  assert.ok(scores.every((s) => s.place === 1));
  until('vote');
  until('final');
  assert.deepEqual(room.game.tally[1].points, 3);
  const { awards } = game.publicView(room, ctx);
  assert.equal(awards.bestDrawer.ids.length, 4);
  assert.equal(awards.worstDrawer, undefined);
});

test('the review goes from the last guess up, and hides what is still to come', () => {
  const { room, ctx, until, wait, round } = start(5);
  until('title');
  while (room.game.phase !== 'reveal') round((id, p) => (p && room.game.phase === 'guess' ? 'zzz' : `Título secreto ${id}`));
  const tops = [];
  for (let i = 0; i < 5; i++) {
    const view = game.publicView(room, ctx);
    tops.push([view.phase, view.items.map((x) => x.kind).join()]);
    if (i < 4) { assert.ok(!JSON.stringify(view).includes('secreto')); }
    wait();
  }
  assert.deepEqual(tops, [
    ['reveal', 'guess'], ['reveal', 'draw,guess'], ['verdict', 'guess,draw,guess'],
    ['reveal', 'draw,guess,draw,guess'], ['verdict', 'title,draw,guess,draw,guess'],
  ]);
  assert.equal(room.game.phase, 'like');
});

test('"¿Y ahora?": one call each per stage, and the two at stake do not vote', () => {
  const { room, say, until, round, ctx } = start(4);
  until('title');
  round((id) => `Cosa ${'abcd'[id - 1]}`.repeat(3));
  round();
  round(() => 'zzzzzz qqqqq');
  until('verdict');
  const [, drawing, guess] = currentThread(room.game);
  assert.equal(game.privateView(room, drawing.by).canCall, true);
  say(drawing.by, { type: 'call' });
  assert.equal(room.game.phase, 'appeal');
  assert.deepEqual(new Set(game.publicView(room, ctx).voters).size, 2);
  say(drawing.by, { type: 'vote', choice: 1 });
  say(guess.by, { type: 'vote', choice: 1 });
  assert.deepEqual(room.game.votes, {});
  const others = room.players.map((p) => p.id).filter((id) => id !== drawing.by && id !== guess.by);
  const end = room.game.endsAt;
  for (const id of others) say(id, { type: 'vote', choice: 1 });
  assert.equal(room.game.speed, 2);
  assert.ok(room.game.endsAt < end);
  until('verdict');
  assert.equal(drawing.result, 'yes');
  assert.equal(game.privateView(room, drawing.by).canCall, false);
  until('like');
  assert.equal(room.game.tally[drawing.by].points, 1);
  until('verdict');
  assert.equal(game.privateView(room, drawing.by).canCall, false);
  assert.equal(game.privateView(room, others[0]).canCall, true);
});

test('deadlines are whole milliseconds, because alarms ignore fractions', () => {
  const { room, ctx, say } = start(5);
  ctx.now += 1001;
  for (const id of [1, 2, 3, 4, 5]) say(id, { type: 'vote', choice: 0 });
  assert.equal(room.game.speed, 2);
  assert.ok(Number.isInteger(room.game.endsAt));
});

test('a near miss goes to the vote on its own, and a tie is decided at random', () => {
  for (const [random, result] of [[() => 0.1, 'yes'], [() => 0.9, 'no']]) {
    const { room, until, round, ctx } = start(4);
    until('title');
    round(() => 'El señor de los anillos');
    round();
    round(() => 'El señor de los pasteles');
    until('appeal');
    ctx.random = random;
    until('verdict');
    assert.equal(currentThread(room.game)[1].result, result);
  }
});

test('blank turns: random title, and the last valid title carries on past blanks', () => {
  const { room, ctx, until, wait, round } = start(5);
  until('title');
  wait(); // nobody writes
  assert.ok(TITLES[room.game.category].includes(room.game.threads[0].items[0].text));
  wait(); // nobody draws
  assert.equal(room.game.phase === 'guess' && game.privateView(room, 1).skip, true);
  game.tick(room, ctx); // everyone is sitting out, so it moves straight on
  assert.equal(room.game.phase, 'draw');
  for (const id of room.game.order) assert.ok(TITLES[room.game.category].includes(game.privateView(room, id).prompt));
  round();
  wait();
  for (const t of room.game.threads) assert.equal(t.items[3].given, t.items[0].text);
});

test('unfinished work is sent when time runs out, and late answers are ignored', () => {
  const { room, say, until, wait } = start(4);
  until('title');
  const { turn } = room.game;
  say(1, { type: 'text', text: 'A medias' });
  assert.equal(say(2, { type: 'text', text: '   ', done: true }).quiet, false);
  wait();
  assert.ok(room.game.threads.some((t) => t.items[0].text === 'A medias'));
  say(1, { type: 'text', turn, text: 'Tarde', done: true });
  assert.equal(room.game.work[1].done, false);
});

test('a player who drops out is waited for briefly, then filled in', () => {
  const { room, ctx, say, until } = start(4);
  until('title');
  ctx.online.delete(4);
  for (const id of [1, 2, 3]) say(id, { type: 'text', text: 'Hola', done: true });
  assert.equal(room.game.phase, 'title');
  const before = ctx.now;
  until('draw');
  assert.ok(ctx.now - before <= 8000);
  until('final');
});

test('the clock stops with nobody there, and the review waits for the big screen', () => {
  const { room, ctx, until } = start(4);
  const online = ctx.online;
  ctx.online = new Set();
  game.tick(room, ctx);
  assert.equal(game.wakeAt(room, ctx), null);
  ctx.now += 1e7;
  ctx.online = online;
  game.tick(room, ctx);
  assert.equal(room.game.phase, 'vote');
  until('reveal');
  ctx.hostOnline = false;
  game.tick(room, ctx);
  assert.equal(game.publicView(room, ctx).paused, 'host');
});

test('only the leader pauses, and only the review', () => {
  const { room, ctx, say, until } = start(4);
  say(1, { type: 'pause', on: true });
  assert.equal(game.publicView(room, ctx).paused, null);
  until('reveal');
  say(2, { type: 'pause', on: true });
  assert.equal(game.publicView(room, ctx).paused, null);
  say(1, { type: 'pause', on: true });
  assert.equal(game.wakeAt(room, ctx), null);
  say(1, { type: 'pause', on: false });
  until('final');
});

test('one like each per thread, never for your own work', () => {
  const { room, say, until, round } = start(4);
  until('title');
  round(); round(); round(() => 'zzzzz');
  until('like');
  const items = currentThread(room.game);
  const fan = items[0].by;
  say(fan, { type: 'vote', choice: 0 });
  assert.deepEqual(room.game.votes, {});
  say(fan, { type: 'vote', choice: 2 });
  say(fan, { type: 'vote', choice: 1 });
  assert.deepEqual(room.game.votes, { [fan]: 1 });
  until('reveal');
  assert.equal(room.game.tally[items[1].by].likes, 1);
  assert.equal(room.game.tally[items[1].by].points, 0);
});

test('stage 2 offers the category that lost against a new one, and lets latecomers in', () => {
  const { room, ctx, say, until, add } = start(4);
  const [first] = room.game.options;
  for (const id of [1, 2, 3, 4]) say(id, { type: 'vote', choice: 1 });
  until('title');
  const played = room.game.category;
  const late = add(9);
  assert.equal(game.privateView(room, late).playing, false);
  until('scores');
  until('vote');
  assert.ok(room.game.options.includes(first) && !room.game.options.includes(played));
  until('title');
  assert.ok(room.game.order.includes(late));
  assert.equal(room.game.rounds, 4);
  assert.throws(() => add(10), (e) => e.code === 'started');
  until('final');
  rules.backToLobby(room, ctx.online);
  assert.equal(room.phase, 'lobby');
});

test('during play, screens never learn what anyone wrote or drew', () => {
  const { room, ctx, say, until } = start(4);
  until('title');
  say(1, { type: 'text', text: 'Supersecreto' });
  assert.ok(!JSON.stringify(game.publicView(room, ctx)).includes('Supersecreto'));
  assert.ok(!JSON.stringify(game.privateView(room, 2)).includes('Supersecreto'));
});

test('drawings are checked before they are stored', () => {
  assert.deepEqual(game.cleanDrawing([[1, 2, 3, 4], [1, 2, 3], [5000, 1], ['a', 1], 'x', [], [7, 7]]), [[1, 2, 3, 4], [7, 7]]);
  assert.deepEqual(game.cleanDrawing('nope'), []);
  assert.equal(game.cleanDrawing(Array.from({ length: 30 }, () => Array(1000).fill(1))).length, 20);
});

test('matching guesses', () => {
  const check = (expected, pairs) => {
    for (const [title, guess] of pairs) assert.equal(compare(title, guess), expected, `${title} / ${guess}`);
  };
  check('yes', [
    ['Star Wars: The return of the jedi', 'The return of the jedi'],
    ['Tiburón', 'tiburon'], ['Spider-Man', 'espiderman'], ['E.T., el extraterrestre', 'ET el extraterrestre'],
    ['El señor de los anillos', 'señor anillos'], ['Los 3 cerditos', 'Los tres cerditos'],
    ['Blancanieves y los siete enanitos', 'Blancanieves y los 7 enanitos'], ['Up', 'UP'], ['Hulk', 'El increíble Hulk'], ['El rey león', 'Rey leon'],
    ['Harry Potter y la piedra filosofal', 'Harry Poter y la piedra filosofal'], ['Rocky II', 'Rocky 2'],
    ['Mi perro se comió las llaves', 'El perro se comió mis llaves'], ['Star wars the return of the jedi', 'The return of the jedi'],
    ['Ratatouille', 'Ratatuille'],
  ]);
  check('near', [
    ['Harry Potter y la piedra filosofal', 'Harry Potter y la cámara secreta'],
    ['El señor de los anillos', 'El señor de los pasteles'], ['Rafa Nadal', 'Nadal'], ['Regreso al futuro', 'Volver al futuro'], ['Toy Story 3', 'Toy Story 2'],
    ['El gato con botas', 'El pato con botas'],
  ]);
  check('no', [
    ['Star Wars: The return of the jedi', 'Star Wars'], ['Tiburón', 'Jaws'], ['La bella y la bestia', 'La liebre y la tortuga'],
    ['Superman', 'Spider-Man'], ['Titanic', ''], ['La casa de papel', 'La de la'],
    ['Había mucho tráfico', 'Un atasco enorme'],
  ]);

});

test('10 categories with 20 different fillers each, all short enough to pass on', () => {
  assert.equal(CATEGORIES.length, 10);
  for (const c of CATEGORIES) {
    assert.equal(new Set(TITLES[c]).size, 20);
    assert.ok(TITLES[c].every((t) => rules.cleanText(t, 60) === t));
  }
});

test('a player who is only briefly away when a stage starts still plays it', () => {
  const { room, ctx, until } = start(5);
  ctx.online.delete(5);
  game.tick(room, ctx);
  until('title');
  assert.equal(room.game.order.length, 5);
  assert.equal(room.game.rounds, 4);
  until('scores');
  until('vote');
  until('title');
  assert.equal(room.game.order.length, 4); // gone for minutes by now
});

test('no two threads start from the same title', () => {
  for (let i = 0; i < 30; i++) {
    const { room, say, until, wait } = start(5);
    until('title');
    const ideas = room.players.flatMap((p) => room.game.work[p.id].ideas);
    assert.equal(new Set(ideas).size, ideas.length);
    TITLES[room.game.category].slice(0, 4).forEach((title, n) => say(n + 1, { type: 'text', text: title.toUpperCase(), done: true }));
    wait();
    const titles = room.game.threads.map((t) => t.items[0].text.toUpperCase());
    assert.equal(new Set(titles).size, 5);
  }
});

test('a silent phone is checked on, and not waited for once it counts as gone', () => {
  const { room, ctx, say, until } = start(5);
  until('title');
  const lost = ctx.now;
  ctx.lastSeen = new Map([[5, lost]]);
  ctx.goneBy = new Map([[5, lost + 12000]]);
  for (const id of [1, 2, 3, 4]) say(id, { type: 'text', text: `Hola ${id}`, done: true });
  assert.equal(game.wakeAt(room, ctx), lost + 12000);
  ctx.now = lost + 12000;
  ctx.online.delete(5);
  game.tick(room, ctx);
  assert.equal(room.game.phase, 'draw');
});
