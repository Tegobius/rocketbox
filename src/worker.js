import { DurableObject } from 'cloudflare:workers';
import { renderSVG } from 'uqr';
import * as rules from './room.js';
import { gameById } from '../public/shared/games.js';

const IDLE_MS = 30 * 60 * 1000;

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!gameById(body?.gameId)) return json({ error: 'That game does not exist.' }, 400);
      for (let attempt = 0; attempt < 10; attempt++) {
        const code = rules.randomCode();
        const hostToken = await env.ROOMS.getByName(code).create(code, body.gameId);
        if (hostToken) return json({ code, hostToken });
      }
      return json({ error: 'Could not open a room. Try again in a moment.' }, 503);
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
    });
  }

  // Returns the host's secret, or null when this code is already in use.
  async create(code, gameId) {
    if (this.room) return null;
    const hostToken = crypto.randomUUID();
    this.room = rules.createRoom({ code, gameId, hostToken });
    await this.ctx.storage.put('room', this.room);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    return hostToken;
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 1000) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    try {
      if (!this.room) throw rules.noRoom();
      const who = ws.deserializeAttachment();
      if (!who) this.identify(ws, msg);
      else if (who.role === 'host') {
        if (msg.type === 'close') return await this.closeRoom();
        this.hostMessage(msg);
      } else this.playerMessage(ws, who.id, msg);
    } catch (error) {
      if (!(error instanceof rules.RoomError)) throw error;
      this.send(ws, { type: 'error', code: error.code, message: error.message, fatal: error.fatal });
      if (error.fatal) ws.close(4000, error.code);
      return;
    }
    await this.ctx.storage.put('room', this.room);
    this.broadcast();
  }

  // The first message on every socket says who it is.
  identify(ws, msg) {
    if (msg.type === 'host') {
      if (msg.token !== this.room.hostToken) throw rules.noRoom();
      this.replace((who) => who.role === 'host');
      ws.serializeAttachment({ role: 'host' });
    } else if (msg.type === 'join') {
      const player = rules.join(this.room, msg);
      this.replace((who) => who.id === player.id);
      ws.serializeAttachment({ role: 'player', id: player.id });
      this.send(ws, { type: 'joined', id: player.id });
    } else {
      throw rules.noRoom();
    }
  }

  hostMessage(msg) {
    if (msg.type === 'start') rules.start(this.room, this.online());
    else if (msg.type === 'lobby') rules.backToLobby(this.room);
    else if (msg.type === 'remove') {
      this.replace((who) => who.id === msg.id, { type: 'removed', message: 'The host removed you from this room.' });
      rules.removePlayer(this.room, msg.id);
    }
  }

  playerMessage(ws, id, msg) {
    if (msg.type === 'stamp') rules.pickStamp(this.room, id, msg.stamp);
    else if (msg.type === 'leave') {
      rules.removePlayer(this.room, id);
      ws.serializeAttachment({ role: 'gone' });
      ws.close(4000, 'left');
    }
  }

  async webSocketClose(ws) {
    ws.serializeAttachment({ role: 'gone' });
    if (this.room) this.broadcast();
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  // Codes are recycled once a room has sat empty.
  async alarm() {
    if (this.identified().length) return this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    this.room = null;
    await this.ctx.storage.deleteAll();
  }

  async closeRoom() {
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, { type: 'closed', message: 'The host closed this room.' });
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

  online() {
    return new Set(this.identified().filter(({ who }) => who.role === 'player').map(({ who }) => who.id));
  }

  // Ends any older socket for the same person, so only the newest screen is live.
  replace(matches, notice = { type: 'replaced', message: 'You opened this room somewhere else.' }) {
    for (const { ws, who } of this.identified()) {
      if (!matches(who)) continue;
      this.send(ws, notice);
      ws.serializeAttachment({ role: 'gone' });
      ws.close(4000, notice.type);
    }
  }

  broadcast() {
    const sockets = this.identified();
    const view = rules.publicView(this.room, {
      online: this.online(),
      hostOnline: sockets.some(({ who }) => who.role === 'host'),
    });
    for (const { ws } of sockets) this.send(ws, { type: 'state', room: view });
  }

  send(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // The socket is already closing; webSocketClose will update everyone.
    }
  }
}
