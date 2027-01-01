// The rules of "Ni parecido", free of platform code. The Room calls in with
// ctx = { now, online, hostOnline, random, scale } and stores whatever is left in `room.game`.
import { cleanText, leader } from '../room.js';
import { INK_MAX, TITLE_MAX, roundsFor } from '../../public/shared/ni-parecido.js';
import { CATEGORIES, TITLES } from './titles.js';
import { compare, words } from './match.js';

export const STAGES = 2;
export const MS = {
  vote: 20000, chosen: 4000,
  title: 30000, draw: 90000, guess: 45000,
  showGuess: 3000, showDrawing: 4500, showBlank: 2000,
  hit: 4500, miss: 6000, appeal: 15000,
  like: 10000, scores: 12000,
};
// Work phases last this much longer than phones show, so the last stroke arrives in time.
const LATE = 800;
// A phone that drops out keeps its turn this long before everyone else stops waiting for it.
const AWAY = 8000;
// A stage leaves out only players who have been gone this long when it starts. Anyone else can still come back to it.
const LEFT = 60000;

const WORK = ['title', 'draw', 'guess'];
const REVIEW = ['reveal', 'verdict', 'appeal', 'like', 'scores'];
const VOTES = ['vote', 'appeal', 'like'];

const shuffle = (list, random) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const seated = (room) => room.players.filter((p) => p.stamp);
const isHere = (g, id, ctx, grace = AWAY) => ctx.online.has(id) || (id in g.goneAt && ctx.now - g.goneAt[id] < grace);

// ---- Flow ----

export function begin(room, ctx) {
  const [a, b] = shuffle(CATEGORIES, ctx.random);
  room.game = { stage: 1, turn: 0, category: null, lost: null, tally: {}, goneAt: {}, drawings: [], holding: false };
  room.open = true;
  enter(room, ctx, 'vote', MS.vote, { options: [a, b] });
}

function enter(room, ctx, phase, ms, extra = {}) {
  const g = room.game;
  Object.assign(g, { phase, turn: g.turn + 1, votes: {}, speed: 1, left: null, endsAt: ms === null ? null : ctx.now + Math.ceil(ms / ctx.scale) }, extra);
}

// Brings the game up to date with the clock and with who is connected.
// Returns true when something changed that every screen should hear about.
export function tick(room, ctx) {
  const g = room.game;
  const before = `${g.turn} ${g.speed} ${g.left}`;
  for (const { id } of room.players) {
    if (ctx.online.has(id)) delete g.goneAt[id];
    else g.goneAt[id] ??= ctx.lastSeen?.get(id) ?? ctx.now;
  }

  const hold = pausedBy(room, ctx);
  if (hold && g.endsAt !== null) {
    g.left = Math.max(0, g.endsAt - ctx.now);
    g.endsAt = null;
  } else if (!hold && g.left !== null) {
    g.endsAt = ctx.now + g.left;
    g.left = null;
  }

  if (g.endsAt !== null) {
    if (g.endsAt <= ctx.now || (WORK.includes(g.phase) && !waitingFor(room, ctx).length)) next(room, ctx);
    else if (VOTES.includes(g.phase) && g.speed === 1 && !waitingFor(room, ctx).length) {
      g.speed = 2;
      // Whole milliseconds only. Alarms drop the fraction, so they would fire too early to count.
      g.endsAt = ctx.now + Math.ceil((g.endsAt - ctx.now) / 2);
    }
  }
  return before !== `${g.turn} ${g.speed} ${g.left}`;
}

// When tick has to run again, or null if only a person can move things on.
export function wakeAt(room, ctx) {
  const g = room.game;
  if (g.endsAt === null) return null;
  const times = [g.endsAt];
  if (WORK.includes(g.phase) || VOTES.includes(g.phase)) {
    for (const at of Object.values(g.goneAt)) if (at + AWAY > ctx.now) times.push(at + AWAY);
    // A phone that loses its network says nothing, so look again when its silence would count as gone.
    for (const id of waitingFor(room, ctx)) if (ctx.goneBy?.has(id)) times.push(ctx.goneBy.get(id));
  }
  return Math.min(...times);
}

function pausedBy(room, ctx) {
  const g = room.game;
  if (!ctx.online.size) return 'empty';
  if (!REVIEW.includes(g.phase)) return null;
  if (!ctx.hostOnline) return 'host';
  return g.holding ? 'leader' : null;
}

function waitingFor(room, ctx) {
  const g = room.game;
  if (WORK.includes(g.phase)) return g.order.filter((id) => !g.work[id].done && isHere(g, id, ctx));
  return voters(room).filter((id) => !(id in g.votes) && isHere(g, id, ctx));
}

function next(room, ctx) {
  const g = room.game;
  switch (g.phase) {
    case 'vote': {
      const counts = [0, 1].map((i) => Object.values(g.votes).filter((v) => v === i).length);
      const tie = counts[0] === counts[1];
      const won = tie ? Math.floor(ctx.random() * 2) : Number(counts[1] > counts[0]);
      g.category = g.options[won];
      g.lost = g.options[1 - won];
      return enter(room, ctx, 'chosen', MS.chosen, { counts, tie });
    }
    case 'chosen':
      return startStage(room, ctx);
    case 'title':
    case 'draw':
    case 'guess':
      collect(room, ctx);
      if (g.step < g.rounds) return startRound(room, ctx, g.step + 1);
      return startThread(room, ctx, 0);
    case 'reveal':
      return reveal(room, ctx, g.top - 1);
    case 'appeal': {
      const votes = Object.values(g.votes);
      const yes = votes.filter(Boolean).length;
      const tie = yes * 2 === votes.length;
      const pass = tie ? ctx.random() < 0.5 : yes * 2 > votes.length;
      const { drawing } = pair(g);
      drawing.result = pass ? 'yes' : 'no';
      drawing.appeal = { yes, no: votes.length - yes, tie };
      return enter(room, ctx, 'verdict', MS.hit);
    }
    case 'verdict':
      settle(g);
      if (g.top > 0) return reveal(room, ctx, g.top - 1);
      return finishThread(room, ctx);
    case 'like':
      for (const at of Object.values(g.votes)) tally(g, thread(g).items[at].by).likes++;
      if (g.thread + 1 < g.threads.length) return startThread(room, ctx, g.thread + 1);
      return enter(room, ctx, 'scores', MS.scores);
    case 'scores':
      if (g.stage === STAGES) {
        room.open = true;
        return enter(room, ctx, 'final', null);
      }
      g.stage++;
      return enter(room, ctx, 'vote', MS.vote, {
        options: shuffle([g.lost, shuffle(CATEGORIES.filter((c) => c !== g.lost && c !== g.category), ctx.random)[0]], ctx.random),
      });
  }
}

// ---- Playing ----

// How far each round's hand-off moves a thread around the circle. No position repeats, so nobody
// sees a thread twice, and the jumps vary so you don't always receive from the same person.
export function passes(players, rounds, random) {
  let best;
  let most = -1;
  for (let attempt = 0; attempt < 60; attempt++) {
    const order = [0, ...shuffle(Array.from({ length: players - 1 }, (_, i) => i + 1), random).slice(0, rounds)];
    const jumps = new Set(order.slice(1).map((to, i) => (to - order[i] + players) % players)).size;
    if (jumps > most) [best, most] = [order, jumps];
  }
  return best;
}

function startStage(room, ctx) {
  const g = room.game;
  const here = seated(room).filter((p) => isHere(g, p.id, ctx, LEFT));
  // Four are needed to play. If people have dropped out, their turns are filled in for them.
  const players = here.length >= 4 ? here : seated(room);
  g.order = shuffle(players.map((p) => p.id), ctx.random);
  g.rounds = roundsFor(g.order.length, room.long);
  g.pass = passes(g.order.length, g.rounds, ctx.random);
  g.threads = g.order.map(() => ({ items: [] }));
  g.called = [];
  for (const id of g.order) tally(g, id).stage = 0;
  if (g.stage === STAGES) room.open = false;
  startRound(room, ctx, 0);
}

const threadFor = (g, id) => g.threads[(g.order.indexOf(id) - g.pass[g.step] + g.order.length) % g.order.length];
// The title a drawer works from: the newest one that isn't blank.
const lastText = (items) => items.findLast((item) => item.text).text;

function startRound(room, ctx, step) {
  const g = room.game;
  g.step = step;
  g.work = {};
  const ideas = shuffle(TITLES[g.category], ctx.random);
  const share = Math.min(5, Math.floor(ideas.length / g.order.length));
  const phase = step === 0 ? 'title' : step % 2 ? 'draw' : 'guess';
  for (const id of g.order) {
    // With no drawing to guess, this player sits the round out.
    const skip = phase === 'guess' && !threadFor(g, id).items.at(-1).drawing;
    g.work[id] = { done: skip, skip, text: '', drawing: null };
    // "Dame uno" takes from these. Everyone gets different ones.
    if (phase === 'title') g.work[id].ideas = ideas.splice(0, share);
  }
  enter(room, ctx, phase, MS[phase] + LATE * ctx.scale);
}

function collect(room, ctx) {
  const g = room.game;
  const kind = g.phase;
  const same = (text) => words(text).join(' ');
  const written = new Set(g.order.map((id) => same(g.work[id].text)));
  const spare = shuffle(TITLES[g.category], ctx.random).filter((title) => !written.has(same(title)));
  for (const id of g.order) {
    const { text, drawing, skip } = g.work[id];
    const { items } = threadFor(g, id);
    const item = { kind, by: id };
    if (kind === 'title') {
      item.text = text || spare.pop();
      item.filler = !text;
    } else if (kind === 'draw') {
      item.given = lastText(items);
      item.drawing = drawing;
    } else {
      item.text = text;
      item.skip = skip;
      if (!text) item.carries = lastText(items);
    }
    items.push(item);
  }
  g.work = {};
}

// ---- Reviewing ----

const thread = (g) => g.threads[g.thread];
// The drawing and guess being compared once the text above them is showing.
const pair = (g) => ({ drawing: thread(g).items[g.top + 1], guess: thread(g).items[g.top + 2] });
const tally = (g, id) => (g.tally[id] ??= { points: 0, stage: 0, drawn: 0, drawnHits: 0, guessed: 0, guessedHits: 0, likes: 0 });

function score(g, id) {
  tally(g, id).points++;
  tally(g, id).stage++;
}

function startThread(room, ctx, index) {
  const g = room.game;
  g.thread = index;
  reveal(room, ctx, thread(g).items.length - 1);
}

function reveal(room, ctx, top) {
  const g = room.game;
  const item = thread(g).items[top];
  g.top = top;
  const isText = item.kind !== 'draw';
  if (!isText) return enter(room, ctx, 'reveal', item.drawing ? MS.showDrawing : MS.showBlank);
  if (top === thread(g).items.length - 1) return enter(room, ctx, 'reveal', item.text ? MS.showGuess : MS.showBlank);

  const { drawing, guess } = pair(g);
  if (!drawing.drawing || !guess.text) {
    drawing.result = 'blank';
    return enter(room, ctx, 'verdict', MS.showBlank);
  }
  drawing.result = compare(drawing.given, guess.text);
  if (drawing.result === 'near') return enter(room, ctx, 'appeal', MS.appeal, { caller: null });
  enter(room, ctx, 'verdict', drawing.result === 'yes' ? MS.hit : MS.miss);
}

function settle(g) {
  const { drawing, guess } = pair(g);
  const hit = drawing.result === 'yes';
  if (hit) {
    score(g, drawing.by);
    score(g, guess.by);
  }
  // Blank turns don't count for the final awards.
  if (drawing.drawing && guess.text) {
    tally(g, drawing.by).drawn++;
    tally(g, drawing.by).drawnHits += hit;
    tally(g, guess.by).guessed++;
    tally(g, guess.by).guessedHits += hit;
  }
}

const likeable = (item) => !item.filler && Boolean(item.text || item.drawing);

function finishThread(room, ctx) {
  const g = room.game;
  const { items } = thread(g);
  const perfect = !items[0].filler && items.every((item) => item.kind !== 'draw' || item.result === 'yes');
  if (perfect) score(g, items[0].by);
  enter(room, ctx, 'like', MS.like, { perfect });
}

// Who has a say right now. The two players whose points are at stake don't.
function voters(room) {
  const g = room.game;
  let ids = seated(room).map((p) => p.id);
  if (g.phase === 'appeal') {
    const { drawing, guess } = pair(g);
    ids = ids.filter((id) => id !== drawing.by && id !== guess.by);
  }
  if (g.phase === 'like') ids = ids.filter((id) => thread(g).items.some((item) => likeable(item) && item.by !== id));
  return ids;
}

const canCall = (room, id) => {
  const g = room.game;
  if (g.phase !== 'verdict' || g.called.includes(id) || !seated(room).some((p) => p.id === id)) return false;
  const { drawing } = pair(g);
  return drawing.result === 'no' && !drawing.appeal;
};

// ---- Messages from phones ----

export function cleanDrawing(raw) {
  const strokes = [];
  let ink = 0;
  for (const stroke of Array.isArray(raw) ? raw : []) {
    if (!Array.isArray(stroke) || !stroke.length || stroke.length % 2) continue;
    if (!stroke.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000)) continue;
    ink += stroke.length;
    if (ink > INK_MAX) break;
    strokes.push(stroke);
  }
  return strokes;
}

// Returns { quiet } when other screens needn't hear about it, and { id, strokes } when a drawing has to be stored.
export function message(room, id, msg, ctx) {
  const g = room.game;
  // Phones say which turn they're answering, so that late answers can't land on the next one.
  const current = msg.turn === g.turn;
  const quiet = { quiet: true };

  if (msg.type === 'text' || msg.type === 'draw') {
    const work = g.work?.[id];
    if (!current || !work || work.done || !WORK.includes(g.phase) || (msg.type === 'draw') !== (g.phase === 'draw')) return quiet;
    if (msg.type === 'text') {
      work.text = cleanText(msg.text, TITLE_MAX);
      // A blank title is a request for a random one. A blank guess isn't an answer.
      work.done = Boolean(msg.done) && (g.phase === 'title' || Boolean(work.text));
      return { quiet: !work.done };
    }
    const strokes = cleanDrawing(msg.strokes);
    if (!strokes.length) {
      work.drawing = null;
      return quiet;
    }
    if (!work.drawing) {
      work.drawing = crypto.randomUUID();
      g.drawings.push(work.drawing);
    }
    work.done = Boolean(msg.done);
    return { quiet: !work.done, id: work.drawing, strokes };
  }

  if (msg.type === 'vote') {
    if (!current || !VOTES.includes(g.phase) || !voters(room).includes(id)) return quiet;
    if (g.phase === 'like') {
      const item = Number.isInteger(msg.choice) && thread(g).items[msg.choice];
      if (!item || !likeable(item) || item.by === id) return quiet;
    } else if (msg.choice !== 0 && msg.choice !== 1) return quiet;
    g.votes[id] = msg.choice;
    return {};
  }

  if (msg.type === 'call') {
    if (!current || !canCall(room, id)) return quiet;
    g.called.push(id);
    enter(room, ctx, 'appeal', MS.appeal, { caller: id });
    return {};
  }

  if (msg.type === 'pause') {
    if (leader(room, ctx.online) !== id || !REVIEW.includes(g.phase)) return quiet;
    g.holding = Boolean(msg.on);
    return {};
  }
  return quiet;
}

// ---- What screens are allowed to see ----

const showItem = (g, item, index) => ({
  index, kind: item.kind, by: item.by, text: item.text, drawing: item.drawing,
  skip: item.skip, carries: item.carries, filler: item.filler, result: item.result === 'near' ? null : item.result,
});

export function publicView(room, ctx) {
  const g = room.game;
  const late = WORK.includes(g.phase) ? LATE : 0;
  const left = g.left ?? (g.endsAt === null ? null : g.endsAt - ctx.now);
  const view = {
    phase: g.phase, turn: g.turn, stage: g.stage, category: g.category,
    left: left === null ? null : Math.max(0, Math.round(left - late)), speed: g.speed, paused: pausedBy(room, ctx),
    step: g.step, rounds: g.rounds, order: g.order ?? [],
  };
  if (WORK.includes(g.phase)) view.done = g.order.filter((id) => g.work[id].done);
  if (VOTES.includes(g.phase)) view.voted = Object.keys(g.votes).map(Number);
  if (g.phase === 'vote' || g.phase === 'chosen') view.options = g.options;
  if (g.phase === 'chosen') Object.assign(view, { counts: g.counts, tie: g.tie });
  if (['reveal', 'verdict', 'appeal', 'like'].includes(g.phase)) {
    const { items } = thread(g);
    Object.assign(view, {
      thread: g.thread, threads: g.threads.length, top: g.top, last: items.length - 1,
      items: items.slice(g.phase === 'like' ? 0 : g.top).map((item, i) => showItem(g, item, i + (g.phase === 'like' ? 0 : g.top))),
    });
    if (g.phase === 'appeal') Object.assign(view, { caller: g.caller, voters: voters(room) });
    if (g.phase === 'verdict') view.appeal = pair(g).drawing.appeal;
    if (g.phase === 'like') {
      view.writer = items[0].by;
      view.perfect = g.perfect;
      view.likes = items.map((_, i) => Object.values(g.votes).filter((v) => v === i).length);
    }
  }
  if (g.phase === 'scores' || g.phase === 'final') view.scores = ranking(room);
  if (g.phase === 'final') view.awards = awards(g);
  return view;
}

export function privateView(room, id) {
  const g = room.game;
  const view = { playing: Boolean(g.order?.includes(id)), points: g.tally[id]?.points ?? 0 };
  const work = g.work?.[id];
  if (WORK.includes(g.phase) && work) {
    const { items } = threadFor(g, id);
    Object.assign(view, { done: work.done, skip: work.skip, draft: g.phase === 'draw' ? work.drawing : work.text });
    if (g.phase === 'title') view.ideas = work.ideas;
    if (g.phase === 'draw') view.prompt = lastText(items);
    if (g.phase === 'guess') view.prompt = items.at(-1).drawing;
  }
  if (VOTES.includes(g.phase)) Object.assign(view, { canVote: voters(room).includes(id), vote: g.votes[id] ?? null });
  if (g.phase === 'verdict') view.canCall = canCall(room, id);
  return view;
}

export function ranking(room) {
  const g = room.game;
  const rows = seated(room)
    .filter((p) => g.tally[p.id])
    .map((p) => ({ id: p.id, points: g.tally[p.id].points, stage: g.tally[p.id].stage }))
    .sort((a, b) => b.points - a.points);
  for (const row of rows) row.place = rows.findIndex((other) => other.points === row.points) + 1;
  return rows;
}

// Best and worst go by percentage, so people who joined late are compared fairly. Ties share the award.
export function awards(g) {
  const rows = Object.entries(g.tally).map(([id, t]) => ({ id: Number(id), ...t }));
  const rate = (turns, hits) => rows.filter((r) => r[turns]).map((r) => ({ id: r.id, value: r[hits] / r[turns] }));
  const pick = (list, value) => ({ value, ids: list.filter((r) => r.value === value).map((r) => r.id) });
  const out = {};
  for (const [list, best, worst] of [
    [rate('drawn', 'drawnHits'), 'bestDrawer', 'worstDrawer'],
    [rate('guessed', 'guessedHits'), 'bestGuesser', 'worstGuesser'],
  ]) {
    if (!list.length) continue;
    const max = Math.max(...list.map((r) => r.value));
    const min = Math.min(...list.map((r) => r.value));
    if (max > 0) out[best] = pick(list, max);
    if (min < max) out[worst] = pick(list, min);
  }
  const likes = Math.max(0, ...rows.map((r) => r.likes));
  if (likes) out.mostLikes = pick(rows.map((r) => ({ id: r.id, value: r.likes })), likes);
  return out;
}
