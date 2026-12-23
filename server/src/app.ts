import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { field, GAMES, RuleError, type GameId } from '@cards/engine';
import sirv from 'sirv';
import { Server } from 'socket.io';
import { identify, type Identity } from './identity';
import { parseSettings, Room } from './room';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 1000;
const CLOSE_MS = 3000;
const TELL_MS = 5000;
/** Together, the longest a lost connection goes unnoticed. */
const PING_INTERVAL_MS = 4000;
/** A Player may be silent for 10 seconds. The extra second leaves room for a slow reply. */
const PING_TIMEOUT_MS = 11_000;

/** Rooms live only in this process, so the app must run as a single instance. */
export function createApp() {
  const rooms = new Map<string, Room>();
  const roomOf = new Map<string, Room>();
  /** Removals a Player's app has not confirmed: it may be offline, and would rejoin through its invite link. */
  const untold = new Map<string, { code: string; reason: string }>();
  const serveClient = sirv(join(__dirname, '../../client/dist'), { single: true, dev: process.env.NODE_ENV !== 'production' });
  const http = createServer((req, res) =>
    serveClient(req, res, () => {
      res.statusCode = 404;
      res.end('Not found. Run "npm run build" first.');
    }),
  );
  const io = new Server(http, { maxHttpBufferSize: 10_000, pingInterval: PING_INTERVAL_MS, pingTimeout: PING_TIMEOUT_MS });

  function publish(room: Room) {
    if (room.players.length === 0) rooms.delete(room.code);
    room.players.forEach(({ id }) => io.to(id).emit('room', room.view(id)));
  }

  function leave(id: string) {
    myRoom(id).leave(id);
  }

  function tellRemoved(id: string) {
    const removal = untold.get(id);
    if (!removal) return;
    io.to(id).timeout(TELL_MS).emit('removed', removal, (_late: Error | null, answers: unknown[]) => {
      if (answers.length && untold.get(id) === removal) untold.delete(id);
    });
  }

  function myRoom(id: string) {
    const room = roomOf.get(id);
    if (!room?.players.some((p) => p.id === id)) throw new RuleError('You are not in a room.');
    return room;
  }

  const isSeated = (id: string) => roomOf.get(id)?.players.some((p) => p.id === id) ?? false;

  function enter(room: Room, { id, name }: Identity) {
    if (isSeated(id)) {
      // Two tabs may open one invite link at the same time.
      if (roomOf.get(id) === room) return;
      throw new RuleError('Leave your current room first.');
    }
    // Set first: joining publishes the room straight away.
    const before = roomOf.get(id);
    roomOf.set(id, room);
    try {
      room.join(id, name);
    } catch (error) {
      if (before) roomOf.set(id, before);
      else roomOf.delete(id);
      throw error;
    }
  }

  function create(payload: unknown, me: Identity) {
    const game = field(payload, 'game');
    if (typeof game !== 'string' || !Object.hasOwn(GAMES, game)) throw new RuleError('Unknown game.');
    const settings = parseSettings(game as GameId, payload);
    if (rooms.size >= MAX_ROOMS) throw new RuleError('The server is full. Try again later.');
    let code: string;
    do code = Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    while (rooms.has(code));
    const room = new Room(code, game as GameId, settings, publish);
    enter(room, me);
    rooms.set(code, room);
  }

  io.on('connection', (socket) => {
    const me = identify(socket.handshake.auth.token);
    void socket.join(me.id);
    socket.emit('identity', me);

    const on = (event: string, handle: (payload: unknown) => void) =>
      socket.on(event, (payload: unknown, ack: unknown) => {
        let error: string | null = null;
        try {
          handle(payload);
        } catch (e) {
          error = e instanceof RuleError ? e.message : 'Something went wrong on the server.';
          if (!(e instanceof RuleError)) console.error(e);
        }
        if (typeof ack === 'function') ack(error);
      });

    on('create', (payload) => create(payload, me));
    on('join', (code) => {
      const room = typeof code === 'string' ? rooms.get(code.trim().toUpperCase()) : undefined;
      if (!room) throw new RuleError('No room has that code. It may have closed.');
      enter(room, me);
    });
    on('leave', () => {
      leave(me.id);
      roomOf.delete(me.id);
      io.to(me.id).emit('room', null);
    });
    on('ready', (ready) => myRoom(me.id).setReady(me.id, ready === true));
    on('settings', (payload) => {
      const room = myRoom(me.id);
      const named = field(payload, 'removed');
      const removed = room.changeSettings(me.id, parseSettings(room.game, payload), Array.isArray(named) ? named : []);
      const reason = `The host lowered the maximum number of players in room ${room.code}, and you were one of the last to arrive.`;
      for (const id of removed) {
        roomOf.delete(id);
        untold.set(id, { code: room.code, reason });
        tellRemoved(id);
        io.to(id).emit('room', null);
      }
    });
    on('start', () => myRoom(me.id).start(me.id));
    on('endMatch', () => myRoom(me.id).endMatch(me.id));
    on('answer', (payload) => myRoom(me.id).answer(me.id, field(payload, 'id'), field(payload, 'accept') === true));
    on('act', (action) => myRoom(me.id).act(me.id, action));

    socket.on('disconnect', () => {
      // The same player may still be connected from another tab.
      if (!io.sockets.adapter.rooms.has(me.id) && isSeated(me.id)) myRoom(me.id).disconnected(me.id);
    });

    if (isSeated(me.id)) myRoom(me.id).reconnected(me.id);
    else {
      roomOf.delete(me.id);
      // First, so that the app does not use its link to rejoin.
      tellRemoved(me.id);
      socket.emit('room', null);
    }
  });

  /** Drops every connection. Rooms live in memory, so their games end here. */
  async function close() {
    let timer: NodeJS.Timeout | undefined;
    const giveUp = new Promise<void>((done) => (timer = setTimeout(done, CLOSE_MS)));
    // A client that never hangs up would keep the server open.
    await Promise.race([io.close(), giveUp]);
    clearTimeout(timer);
  }

  return { http, io, close };
}
