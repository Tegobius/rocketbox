import { DurableObject } from 'cloudflare:workers';
import { renderSVG } from 'uqr';
import * as rules from './room.js';
import * as game from './ni-parecido/game.js';

const IDLE_MS = 30 * 60 * 1000;
// Screens send a ping every 3 seconds. One that has been silent this long has lost its network.
const SILENT_MS = 12_000;
const DRAWING_MAX = 150_000; // characters in the largest message a phone may send

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!rules.playable(body?.gameId)) return json({ error: 'Ese juego no existe.' }, 400);
      for (let attempt = 0; attempt < 10; attempt++) {
        const code = rules.randomCode();
        const hostToken = await env.ROOMS.getByName(code).create(code, body.gameId);
        if (hostToken) return json({ code, hostToken });
      }
      return json({ error: 'No se ha podido abrir la sala. Prueba otra vez dentro de un momento.' }, 503);
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z]{4})\/(ws|qr\.svg)$/);
    if (match) {
      const code = match[1].toUpperCase();
      if (match[2] === 'qr.svg') {
        const svg = renderSVG(`${url.origin}/play?code=${code}`, { border: 2 });
        return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } });
      }
      if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket.' }, 426);
      return env.ROOMS.getByName(code).fetch(request);
    }

    // A drawing's id can't be guessed, and is only told to the screens that may see it.
    const drawing = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})\/drawings\/([0-9a-f-]{36})$/);
    if (drawing) {
      const strokes = await env.ROOMS.getByName(drawing[1]).drawing(drawing[2]);
      if (strokes) return new Response(strokes, { headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=3600' } });
    }

    return json({ error: 'Not found' }, 404);
  },
};

// One instance per room code. Sockets hibernate, so an idle lobby costs nothing.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get('room')) ?? null;
      // Rooms opened before the game existed have no idle time saved.
      if (this.room) this.room.idleAt ??= Date.now() + IDLE_MS;
    });
  }

  // Returns the host's secret, or null when this code is already in use.
  async create(code, gameId) {
    if (this.room) return null;
    const hostToken = crypto.randomUUID();
    this.room = rules.createRoom({ code, gameId, hostToken });
    this.room.idleAt = Date.now() + IDLE_MS;
    await this.save();
    return hostToken;
  }

  drawing(id) {
    return this.ctx.storage.get(`drawing:${id}`);
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > DRAWING_MAX) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    if (raw.length > 1000 && msg.type !== 'draw') return;

    let result = {};
    try {
      if (!this.room) throw rules.noRoom();
      const who = ws.deserializeAttachment();
      if (!who) this.identify(ws, msg);
      else if (who.role === 'host') {
        if (msg.type === 'close') return await this.closeRoom();
        await this.hostMessage(msg);
      } else if (who.role === 'player') result = (await this.playerMessage(ws, who.id, msg)) ?? {};
    } catch (error) {
      if (!(error instanceof rules.RoomError)) throw error;
      this.send(ws, { type: 'error', code: error.code, message: error.message, fatal: error.fatal });
      if (error.fatal) ws.close(4000, error.code);
      return;
    }
    if (result.strokes) await this.ctx.storage.put(`drawing:${result.id}`, JSON.stringify(result.strokes));
    await this.update(result.quiet);
  }

  // What the game needs to know about the world outside its own state.
  context() {
    const now = Date.now();
    const lastSeen = new Map();
    const goneBy = new Map();
    const sockets = this.identified().filter(({ ws, who }) => {
      const seen = Math.max(who.since ?? now, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
      const here = now - seen < SILENT_MS;
      lastSeen.set(who.id, seen);
      if (here) goneBy.set(who.id, seen + SILENT_MS);
      return here;
    });
    return {
      now,
      lastSeen,
      goneBy,
      online: new Set(sockets.filter(({ who }) => who.role === 'player').map(({ who }) => who.id)),
      hostOnline: sockets.some(({ who }) => who.role === 'host'),
      random: Math.random,
      scale: Number(this.env.TIME_SCALE) || 1, // the browser test runs the clock faster
    };
  }

  // Runs after every event: moves the game on if it's time, saves, and tells every screen.
  async update(quiet = false) {
    const changed = this.room.game ? game.tick(this.room, this.context()) : false;
    await this.save();
    if (!quiet || changed) this.broadcast();
  }

  async save() {
    await this.ctx.storage.put('room', this.room);
    const wake = this.room.game ? game.wakeAt(this.room, this.context()) : null;
    // Set every time, even if it looks unchanged: an alarm that is firing right now is already used up.
    await this.ctx.storage.setAlarm(Math.min(wake ?? Infinity, this.room.idleAt));
  }

  // The first message on every socket says who it is.
  identify(ws, msg) {
    if (msg.type === 'host') {
      if (msg.token !== this.room.hostToken) throw rules.noRoom();
      this.replace((who) => who.role === 'host');
      ws.serializeAttachment({ role: 'host', since: Date.now() });
    } else if (msg.type === 'join') {
      const player = rules.join(this.room, msg);
      this.replace((who) => who.id === player.id);
      ws.serializeAttachment({ role: 'player', id: player.id, since: Date.now() });
      this.send(ws, { type: 'joined', id: player.id });
    } else {
      throw rules.noRoom();
    }
  }

  async hostMessage(msg) {
    if (msg.type === 'length') this.room.long = Boolean(msg.long);
    else if (msg.type === 'lobby') await this.backToLobby();
    else if (msg.type === 'remove' && this.room.phase === 'lobby') {
      this.replace((who) => who.id === msg.id, { type: 'removed', message: 'Te han sacado de la sala.' });
      rules.removePlayer(this.room, msg.id);
    }
  }

  async playerMessage(ws, id, msg) {
    const isLeader = rules.leader(this.room, this.context().online) === id;
    if (msg.type === 'stamp') rules.pickStamp(this.room, id, msg.stamp);
    else if (msg.type === 'start') {
      if (!isLeader || this.room.phase !== 'lobby') return;
      rules.start(this.room, this.context().online);
      game.begin(this.room, this.context());
    } else if (msg.type === 'lobby') {
      if (isLeader) await this.backToLobby();
    } else if (msg.type === 'leave') {
      rules.removePlayer(this.room, id);
      ws.serializeAttachment({ role: 'gone' });
      ws.close(4000, 'left');
    } else if (this.room.game) return game.message(this.room, id, msg, this.context());
  }

  async backToLobby() {
    if (this.room.game?.phase !== 'final') return;
    const keys = this.room.game.drawings.map((id) => `drawing:${id}`);
    while (keys.length) await this.ctx.storage.delete(keys.splice(0, 128));
    rules.backToLobby(this.room, this.context().online);
  }

  async webSocketClose(ws) {
    ws.serializeAttachment({ role: 'gone' });
    if (this.room) await this.update();
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  // Wakes for the game's clock, and now and then to recycle the code of a room that has sat empty.
  async alarm() {
    if (!this.room) return;
    if (Date.now() >= this.room.idleAt) {
      if (!this.identified().length) {
        this.room = null;
        await this.ctx.storage.deleteAll();
        return;
      }
      this.room.idleAt = Date.now() + IDLE_MS;
    }
    await this.update(true);
  }

  async closeRoom() {
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, { type: 'closed', message: 'La sala se ha cerrado.' });
      ws.close(4000, 'closed');
    }
    this.room = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  identified() {
    return this.ctx
      .getWebSockets()
      .map((ws) => ({ ws, who: ws.deserializeAttachment() }))
      .filter(({ who }) => who && who.role !== 'gone');
  }

  // Ends any older socket for the same person, so only the newest screen is live.
  replace(matches, notice = { type: 'replaced', message: 'Has abierto esta sala en otro sitio.' }) {
    for (const { ws, who } of this.identified()) {
      if (!matches(who)) continue;
      this.send(ws, notice);
      ws.serializeAttachment({ role: 'gone' });
      ws.close(4000, notice.type);
    }
  }

  broadcast() {
    const context = this.context();
    const view = rules.publicView(this.room, context);
    if (this.room.game) view.game = game.publicView(this.room, context);
    for (const { ws, who } of this.identified()) {
      const mine = this.room.game && who.role === 'player' ? game.privateView(this.room, who.id) : undefined;
      this.send(ws, { type: 'state', room: view, mine });
    }
  }

  send(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // The socket is already closing; webSocketClose will update everyone.
    }
  }
}
