import { randomUUID } from 'node:crypto';
import { createConnection, type AddressInfo } from 'node:net';
import { defaultSettings, shipSquares, type GameId, type RoomView, type Ship } from '@cards/engine';
import { io as connect, type Socket } from 'socket.io-client';
import { createApp } from './app';
import type { Identity } from './identity';

let app: ReturnType<typeof createApp>;
const sockets: Socket[] = [];

beforeEach(async () => {
  app = createApp();
  await new Promise<void>((done) => app.http.listen(0, done));
});
afterEach(async () => {
  // Leave first, so no seat timers outlive the test.
  await Promise.all(sockets.splice(0).map(async (s) => {
    if (s.connected) await s.emitWithAck('leave', null);
    s.disconnect();
  }));
  await app.io.close();
});

async function player(token?: string) {
  const socket = connect('http://localhost:' + (app.http.address() as AddressInfo).port, { auth: { token }, forceNew: true });
  sockets.push(socket);
  const state: { room: RoomView | null } = { room: null };
  socket.on('room', (room) => (state.room = room));
  const first = new Promise((done) => socket.once('room', done));
  const me = await new Promise<Identity>((done) => socket.once('identity', done));
  await first;
  const send = (event: string, payload: unknown = null) => socket.emitWithAck(event, payload) as Promise<string | null>;
  return { socket, state, me, send };
}

const choice = (game: GameId) => ({ game, ...defaultSettings(game) });

async function pair() {
  const a = await player();
  const b = await player();
  expect(await a.send('create', choice('poker'))).toBeNull();
  expect(await b.send('join', a.state.room!.code.toLowerCase())).toBeNull();
  await b.send('ready', true);
  expect(await a.send('start')).toBeNull();
  // Answered after the start was broadcast, so b has it too.
  await b.send('ready', true);
  return { a, b };
}

test('two players join by code and each sees only their own cards', async () => {
  const { a, b } = await pair();
  for (const p of [a, b]) {
    const table = p.state.room!.table!;
    if (table.game !== 'poker') throw new Error('wrong game');
    expect(table.seats.map((s) => s.cards !== null)).toEqual([p === a, p === b]);
  }
  expect(JSON.stringify(a.state.room)).not.toContain(b.me.token);
});

test('the same token gets its seat back, and a new one does not', async () => {
  const { a, b } = await pair();
  b.socket.disconnect();
  await new Promise<void>((done) => a.socket.on('room', (r: RoomView | null) => r && !r.players[1].connected && done()));
  const back = await player(b.me.token);
  expect(back.me.name).toBe(b.me.name);
  expect(back.state.room!.code).toBe(a.state.room!.code);
  expect((await player()).state.room).toBeNull();
});

test('joining the room you already sit in works from a second tab, without a second seat', async () => {
  const host = await player();
  expect(await host.send('create', choice('poker'))).toBeNull();
  const { code } = host.state.room!;
  const tab = await player();
  const otherTab = await player(tab.me.token);
  expect(await Promise.all([tab.send('join', code), otherTab.send('join', code)])).toEqual([null, null]);
  for (const { state } of [tab, otherTab]) expect(state.room!.players.map((p) => p.id)).toEqual([host.me.id, tab.me.id]);

  const other = await player();
  expect(await other.send('create', choice('poker'))).toBeNull();
  expect(await tab.send('join', other.state.room!.code)).toBe('Leave your current room first.');
});

test('a silent disconnection is noticed within 15 seconds, and never before 10', async () => {
  const { socket } = await player();
  // A second connection, because the limits are only announced while it opens.
  socket.disconnect().connect();
  const limits = await new Promise<{ pingInterval: number; pingTimeout: number }>((done) => socket.io.engine.once('handshake', done));
  expect(limits.pingInterval + limits.pingTimeout).toBeLessThanOrEqual(15_000);
  expect(limits.pingTimeout).toBeGreaterThanOrEqual(10_000);
});

test('two tabs that connect with the same new token are one player with one seat', async () => {
  const host = await player();
  expect(await host.send('create', choice('poker'))).toBeNull();
  const { code } = host.state.room!;
  const token = randomUUID();
  const tabs = await Promise.all([player(token), player(token)]);
  expect(tabs.map((tab) => tab.me.token)).toEqual([token, token]);
  expect(await Promise.all(tabs.map((tab) => tab.send('join', code)))).toEqual([null, null]);
  for (const { state } of tabs) expect(state.room!.players.map((p) => p.id)).toEqual([host.me.id, tabs[0].me.id]);
});

test('closing the app disconnects every player, even with a stalled connection', async () => {
  const players = [await player(), await player()];
  const dropped = Promise.all(players.map((p) => new Promise((done) => p.socket.once('disconnect', done))));
  // Never finishes its request, so the HTTP server alone would wait for it.
  const stalled = createConnection((app.http.address() as AddressInfo).port, 'localhost');
  stalled.on('error', () => {});
  await new Promise<void>((done) => stalled.write('GET / HTTP/1.1\r\n', () => done()));

  const began = Date.now();
  try {
    await app.close();
    await dropped;
  } finally {
    stalled.destroy();
  }
  expect(Date.now() - began).toBeLessThan(4000);
});

test('every player gets the time left before the next deal, until the host deals', async () => {
  const { a, b } = await pair();
  const table = a.state.room!.table!;
  if (table.game !== 'poker') throw new Error('wrong game');
  const [turn, other] = table.turn === a.me.id ? [a, b] : [b, a];
  expect(await turn.send('act', { type: 'fold' })).toBeNull();
  // Answered after the result was broadcast, so the other player has it too.
  await other.send('ready', true);
  for (const p of [a, b]) {
    expect(p.state.room!.table!.playing).toBe(false);
    expect(p.state.room!.msLeft).toBeGreaterThan(10_000);
    expect(p.state.room!.msLeft).toBeLessThanOrEqual(15_000);
  }
  expect(await a.send('start')).toBeNull();
  expect(a.state.room).toMatchObject({ table: { playing: true, round: 2 } });
  expect(a.state.room!.msLeft).toBeGreaterThan(15_000);
});

test('everyone sees the settings the host chose, and a visitor is told when the room is full', async () => {
  const [host, friend, visitor] = [await player(), await player(), await player()];
  expect(await host.send('create', { game: 'blackjack', maxPlayers: 2, responseSeconds: null })).toBeNull();
  const { code } = host.state.room!;
  expect(await friend.send('join', code)).toBeNull();
  for (const { state } of [host, friend]) expect(state.room!.settings).toEqual({ maxPlayers: 2, responseSeconds: null });
  expect(await visitor.send('join', code)).toBe('This room is full.');
  expect(visitor.state.room).toBeNull();
});

test('the host changes the settings and everyone gets them at once, but nobody else may change them', async () => {
  const [host, friend] = [await player(), await player()];
  expect(await host.send('settings', { maxPlayers: 3, responseSeconds: 10 })).toBe('You are not in a room.');
  expect(await host.send('create', choice('tienlen'))).toBeNull();
  expect(await friend.send('join', host.state.room!.code)).toBeNull();
  expect(await friend.send('settings', { maxPlayers: 3, responseSeconds: 10 })).toBe('Only the host can change the settings.');
  expect(await host.send('settings', { maxPlayers: 5, responseSeconds: 10 })).toBe('Choose from 2 to 4 players.');
  expect(await host.send('settings', { maxPlayers: 3 })).toMatch('Choose a response time');
  expect(host.state.room!.settings).toEqual({ maxPlayers: 4, responseSeconds: 20 });

  expect(await host.send('settings', { maxPlayers: 3, responseSeconds: null })).toBeNull();
  // Answered after the change was broadcast, so the friend has it too.
  await friend.send('ready', true);
  for (const { state } of [host, friend]) expect(state.room!.settings).toEqual({ maxPlayers: 3, responseSeconds: null });
});

test('the host lets a late arrival into a Blackjack match, and nobody else may answer', async () => {
  const [host, friend] = [await player(), await player()];
  expect(await host.send('create', choice('blackjack'))).toBeNull();
  expect(await host.send('start')).toBeNull();
  expect(await friend.send('join', host.state.room!.code)).toBeNull();
  const { id } = friend.me;
  expect(await friend.send('answer', { id, accept: true })).toBe('Only the host can answer.');
  for (const payload of [undefined, null, 'x', { id: 5, accept: true }]) expect(await host.send('answer', payload)).toBe('This request is no longer open.');
  expect(host.state.room!.openRequests).toEqual([{ id, msLeft: expect.any(Number) }]);
  expect(friend.state.room).toMatchObject({ myRequest: 'open', openRequests: [] });
  expect(await host.send('answer', { id, accept: true })).toBeNull();
  // Answered after the acceptance was broadcast, so the friend has it too.
  await friend.send('ready', false);
  expect(friend.state.room!.myRequest).toBe('accepted');
});

const REMOVED = /^The host lowered the maximum number of players in room [A-Z2-9]{6}, and you were one of the last to arrive/;

/** Two friends in the host's room, and what each is told about a removal. */
async function hostWithFriends() {
  const [host, first, last] = [await player(), await player(), await player()];
  await host.send('create', choice('poker'));
  const { code } = host.state.room!;
  for (const friend of [first, last]) expect(await friend.send('join', code)).toBeNull();
  return { host, first, last, code };
}

function removals(socket: Socket) {
  const got: { code: string; reason: string }[] = [];
  socket.on('removed', (removal, ack) => {
    got.push(removal);
    ack();
  });
  return got;
}

test('a removed player is told why and loses the room, and the others stay', async () => {
  const { host, first, last, code } = await hostWithFriends();
  const [firstTold, lastTold] = [removals(first.socket), removals(last.socket)];
  const lower = { maxPlayers: 2, responseSeconds: 20 };
  for (const removed of [undefined, 'x', [first.me.id], [last.me.id, last.me.id]]) {
    expect(await host.send('settings', { ...lower, removed })).toMatch('The players in the room have changed');
  }
  expect(await host.send('settings', { ...lower, removed: [last.me.id] })).toBeNull();
  // Answered after the removal was sent, so both have what they get.
  expect(await last.send('ready', true)).toBe('You are not in a room.');
  await first.send('ready', true);
  expect(lastTold).toEqual([{ code, reason: expect.stringMatching(REMOVED) }]);
  expect(last.state.room).toBeNull();
  expect(firstTold).toEqual([]);
  expect(first.state.room!.players.map((p) => p.id)).toEqual([host.me.id, first.me.id]);

  // Told once: a new connection starts clean, and may join again.
  const back = connect(`http://localhost:${(app.http.address() as AddressInfo).port}`, { auth: { token: last.me.token }, forceNew: true });
  sockets.push(back);
  const again = removals(back);
  await new Promise((done) => back.once('room', done));
  expect(again).toEqual([]);
  expect(await host.send('settings', { ...lower, maxPlayers: 3 })).toBeNull();
  expect(await last.send('join', code)).toBeNull();
});

test('a player removed while disconnected is told on the next connection, before the empty room', async () => {
  const { host, last, code } = await hostWithFriends();
  last.socket.disconnect();
  await new Promise<void>((done) => host.socket.on('room', (r: RoomView | null) => r?.players[2]?.connected === false && done()));
  expect(await host.send('settings', { maxPlayers: 2, responseSeconds: 20, removed: [last.me.id] })).toBeNull();
  const order: string[] = [];
  const told = removals(last.socket);
  last.socket.on('removed', () => order.push('removed')).on('room', () => order.push('room'));
  last.socket.auth = { token: last.me.token };
  last.socket.connect();
  await new Promise((done) => last.socket.once('room', done));
  expect(told).toEqual([{ code, reason: expect.stringMatching(REMOVED) }]);
  expect(order).toEqual(['removed', 'room']);
});

test('a player who comes back more than an hour after the removal is no longer told', async () => {
  for (const [minutes, times] of [[59, 1], [60, 0]]) {
    const { host, last } = await hostWithFriends();
    last.socket.disconnect();
    await new Promise<void>((done) => host.socket.on('room', (r: RoomView | null) => r?.players[2]?.connected === false && done()));
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      expect(await host.send('settings', { maxPlayers: 2, responseSeconds: 20, removed: [last.me.id] })).toBeNull();
      jest.advanceTimersByTime(minutes * 60_000);
    } finally {
      jest.useRealTimers();
    }
    const told = removals(last.socket);
    last.socket.auth = { token: last.me.token };
    last.socket.connect();
    await new Promise((done) => last.socket.once('room', done));
    expect(told).toHaveLength(times);
  }
});

test('missing or invalid settings are refused with a message, and no room is made', async () => {
  const a = await player();
  const tienlen = { game: 'tienlen', maxPlayers: 4, responseSeconds: 20 };
  for (const maxPlayers of [undefined, null, 1, 5, 2.5, '3']) {
    expect(await a.send('create', { ...tienlen, maxPlayers })).toBe('Choose from 2 to 4 players.');
  }
  for (const responseSeconds of [undefined, 0, 15, '20', [20]]) {
    expect(await a.send('create', { ...tienlen, responseSeconds })).toBe('Choose a response time of 10, 20 or 30 seconds, or no limit.');
  }
  expect(await a.send('create', { game: 'blackjack', maxPlayers: 0, responseSeconds: 20 })).toBe('Choose from 1 to 6 players.');
  expect(a.state.room).toBeNull();
  expect(await a.send('create', { ...tienlen, maxPlayers: 2, responseSeconds: 10 })).toBeNull();
});

test('bad requests get an error and do not stop the server', async () => {
  const a = await player('not-a-token');
  expect(await a.send('join', 'ZZZZZZ')).toMatch('No room');
  expect(await a.send('join', { evil: 1 })).toMatch('No room');
  expect(await a.send('create', { ...choice('poker'), game: '__proto__' })).toBe('Unknown game.');
  expect(await a.send('create')).toBe('Unknown game.');
  expect(await a.send('act', { type: 'fold' })).toBe('You are not in a room.');
  expect(await a.send('create', choice('blackjack'))).toBeNull();
  expect(await a.send('create', choice('blackjack'))).toMatch('current room');
  expect(await a.send('leave')).toBeNull();
  expect(a.state.room).toBeNull();
});

test('only the host can end a match early, and only in Blackjack', async () => {
  for (const game of ['blackjack', 'tienlen', 'poker'] as const) {
    const [host, friend] = [await player(), await player()];
    expect(await host.send('create', choice(game))).toBeNull();
    expect(await friend.send('join', host.state.room!.code)).toBeNull();
    await friend.send('ready', true);
    expect(await host.send('start')).toBeNull();
    expect(await friend.send('endMatch')).toBe('Only the host can end the match.');
    if (game !== 'blackjack') {
      expect(await host.send('endMatch')).toBe('Only a Blackjack match can be ended early.');
      continue;
    }
    expect(await host.send('endMatch')).toBeNull();
    // Answered after the result was broadcast, so the friend has it too.
    await friend.send('ready', true);
    for (const { state } of [host, friend]) {
      expect(state.room!.table).toMatchObject({ matchActive: false, final: { kind: 'draw', endedByHost: true } });
    }
    expect(await host.send('endMatch')).toBe('No match is being played.');
  }
});

test('two players play a Tic-tac-toe round to the end, and a third is told that the room is full', async () => {
  const [a, b, third] = [await player(), await player(), await player()];
  expect(await a.send('create', choice('tictactoe'))).toBeNull();
  const { code, settings } = a.state.room!;
  expect(settings).toEqual({ maxPlayers: 2, responseSeconds: 20, first: 'random' });
  expect(await b.send('join', code)).toBeNull();
  expect(await third.send('join', code)).toBe('This room is full.');
  await b.send('ready', true);
  expect(await a.send('start')).toBeNull();

  const table = () => {
    const { table } = a.state.room!;
    if (table?.game !== 'tictactoe') throw new Error('wrong game');
    return table;
  };
  // Anyone may go first, because the server draws it.
  const [x, o] = table().seats[0].id === a.me.id ? [a, b] : [b, a];
  expect(await o.send('act', { type: 'place', square: 0 })).toBe('It is not your turn.');
  for (const column of [0, 1, 2, 3]) {
    expect(await x.send('act', { type: 'place', square: column })).toBeNull();
    expect(await o.send('act', { type: 'place', square: 30 + column })).toBeNull();
  }
  expect(await x.send('act', { type: 'place', square: 4 })).toBeNull();
  // Answered after the result was broadcast, so both have it.
  await Promise.all([a.send('ready', true), b.send('ready', true)]);
  expect(table()).toMatchObject({ playing: false, result: { winner: x.me.id, reason: 'line' }, points: { [x.me.id]: 1, [o.me.id]: 0 } });
  expect(b.state.room!.table).toEqual(table());
});

test('the host chooses who goes first in Tic-tac-toe, both see it, and a missing or invalid choice is refused', async () => {
  const [host, friend] = [await player(), await player()];
  const wrong = [undefined, null, 'guest', 0, ['host']];
  const refusal = 'Choose who goes first: random, the host or the other player.';
  for (const first of wrong) expect(await host.send('create', { ...choice('tictactoe'), first })).toBe(refusal);
  expect(host.state.room).toBeNull();
  expect(await host.send('create', { ...choice('tictactoe'), first: 'other' })).toBeNull();
  expect(await friend.send('join', host.state.room!.code)).toBeNull();
  await friend.send('ready', true);

  const settings = { maxPlayers: 2, responseSeconds: 20 };
  for (const first of wrong) expect(await host.send('settings', { ...settings, first })).toBe(refusal);
  expect(await friend.send('settings', { ...settings, first: 'host' })).toBe('Only the host can change the settings.');
  for (const { state } of [host, friend]) expect(state.room!.settings).toEqual({ ...settings, first: 'other' });

  expect(await host.send('start')).toBeNull();
  expect(host.state.room!.table).toMatchObject({ turn: friend.me.id });
  expect(await friend.send('act', { type: 'giveUp' })).toBeNull();
  expect(await host.send('settings', { ...settings, first: 'host' })).toBeNull();
  // Answered after the change was broadcast, so the friend has it too.
  await friend.send('ready', true);
  expect(friend.state.room!.settings).toEqual({ ...settings, first: 'host' });
  expect(await host.send('start')).toBeNull();
  expect(host.state.room!.table).toMatchObject({ turn: host.me.id });

  const cards = await player();
  expect(await cards.send('create', { ...choice('poker'), first: 'host' })).toBeNull();
  expect(cards.state.room!.settings).toEqual({ maxPlayers: 6, responseSeconds: 20 });
});

test('the host chooses the settings of a Battleship room, both see them, and missing or invalid ones are refused', async () => {
  const [host, friend] = [await player(), await player()];
  const settings = { maxPlayers: 2, responseSeconds: 20, first: 'random', shootAgain: true };
  expect(choice('battleship')).toEqual({ game: 'battleship', ...settings });
  const wrong: [object, string][] = [
    ...[undefined, null, 'guest'].map((first): [object, string] => [{ first }, 'Choose who goes first: random, the host or the other player.']),
    ...[undefined, null, 'true', 1].map((shootAgain): [object, string] => [{ shootAgain }, 'Choose whether a hit lets a player shoot again.']),
  ];
  for (const [part, refusal] of wrong) expect(await host.send('create', { ...choice('battleship'), ...part })).toBe(refusal);
  expect(host.state.room).toBeNull();
  expect(await host.send('create', { ...choice('battleship'), shootAgain: false })).toBeNull();
  expect(await friend.send('join', host.state.room!.code)).toBeNull();

  for (const [part, refusal] of wrong) expect(await host.send('settings', { ...settings, ...part })).toBe(refusal);
  expect(await friend.send('settings', settings)).toBe('Only the host can change the settings.');
  for (const { state } of [host, friend]) expect(state.room!.settings).toEqual({ ...settings, shootAgain: false });

  expect(await host.send('settings', { ...settings, first: 'other' })).toBeNull();
  // Answered after the change was broadcast, so the friend has it too.
  await friend.send('ready', true);
  expect(friend.state.room!.settings).toEqual({ ...settings, first: 'other' });

  const other = await player();
  expect(await other.send('create', { ...choice('tictactoe'), shootAgain: true })).toBeNull();
  expect(other.state.room!.settings).toEqual({ maxPlayers: 2, responseSeconds: 20, first: 'random' });
});

test('a Tic-tac-toe room is for exactly two', async () => {
  const a = await player();
  for (const maxPlayers of [undefined, 1, 3, 4]) {
    expect(await a.send('create', { ...choice('tictactoe'), maxPlayers })).toBe('This game is for exactly 2 players.');
  }
  expect(a.state.room).toBeNull();
  expect(await a.send('create', { ...choice('tictactoe'), responseSeconds: 15 })).toMatch('Choose a response time');
});

/** Two Players in a Battleship Round, who place their Fleets. */
async function fleetPair() {
  const [a, b] = [await player(), await player()];
  expect(await a.send('create', choice('battleship'))).toBeNull();
  expect(await b.send('join', a.state.room!.code)).toBeNull();
  await b.send('ready', true);
  expect(await a.send('start')).toBeNull();
  // Answered after the start was broadcast, so b has it too.
  await b.send('ready', true);
  const table = ({ state }: typeof a) => {
    const { table } = state.room!;
    if (table?.game !== 'battleship') throw new Error('wrong game');
    return table;
  };
  return { a, b, table };
}

test('two players place their Fleets, and each gets only their own until the round is over', async () => {
  const { a, b, table } = await fleetPair();
  for (const p of [a, b]) expect(Object.keys(table(p).fleets)).toEqual([p.me.id]);

  const fleet = table(a).fleets[a.me.id];
  // Both on the first square, so they touch wherever the others are.
  const touching = fleet.map((ship) => (ship.length === 3 ? { ...ship, square: 0 } : ship));
  expect(await a.send('act', { type: 'arrange', fleet: touching })).toBeNull();
  expect(await a.send('act', { type: 'ready' })).toBe('Ships cannot touch, not even diagonally.');
  expect(await a.send('act', { type: 'arrange', fleet: fleet.slice(1) })).toBe('A fleet has five ships, of 5, 4, 3, 3 and 2 squares.');
  expect(table(a).fleets[a.me.id]).toEqual(touching);
  expect(await a.send('act', { type: 'arrange', fleet })).toBeNull();
  for (const p of [a, b]) expect(await p.send('act', { type: 'ready' })).toBeNull();
  await a.send('ready', true);
  for (const p of [a, b]) {
    expect(table(p)).toMatchObject({ playing: true, placing: false });
    expect(Object.keys(table(p).fleets)).toEqual([p.me.id]);
  }

  expect(await b.send('act', { type: 'giveUp' })).toBeNull();
  await a.send('ready', true);
  expect(table(a)).toMatchObject({ result: { winner: a.me.id, reason: 'gaveUp' }, points: { [a.me.id]: 1, [b.me.id]: 0 } });
  expect(table(a).fleets).toEqual(table(b).fleets);
  expect(table(a).fleets[a.me.id]).toEqual(fleet);
});

test('two players shoot until a Fleet is sunk, and each sees only the sunk ships of the other', async () => {
  const { a, b, table } = await fleetPair();
  for (const p of [a, b]) expect(await p.send('act', { type: 'ready' })).toBeNull();
  await a.send('ready', true);
  // Anyone may go first, because the server draws it.
  const [first, second] = table(a).turn === a.me.id ? [a, b] : [b, a];
  const fleet = table(second).fleets[second.me.id];
  const [last, ...ships] = fleet;
  expect(await second.send('act', { type: 'fire', square: 0 })).toBe('It is not your turn.');

  const sunk: Ship[] = [];
  for (const ship of [...ships, last]) {
    // The view before the last Shot at each ship says nothing about where it is.
    expect(table(first).fleets[second.me.id] ?? []).toEqual(fleet.filter((s) => sunk.includes(s)));
    expect(Object.keys(table(second).fleets)).toEqual([second.me.id]);
    for (const square of shipSquares(ship)) expect(await first.send('act', { type: 'fire', square })).toBeNull();
    sunk.push(ship);
  }
  // Answered after the result was broadcast, so both have it.
  await Promise.all([a.send('ready', true), b.send('ready', true)]);
  expect(table(second)).toEqual(table(first));
  expect(table(first)).toMatchObject({ playing: false, result: { winner: first.me.id, reason: 'sunk' }, points: { [first.me.id]: 1, [second.me.id]: 0 } });
  expect(table(first).fleets[second.me.id]).toEqual(fleet);
  expect(Object.keys(table(first).fleets)).toHaveLength(2);
});
