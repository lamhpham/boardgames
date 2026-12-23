import { defaultSettings, shipSquares, type BattleshipView, type BlackjackView, type Chance, type GameId, type Settings, type TicTacToeView } from '@cards/engine';
import { RECONNECT_MS, Room } from './room';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const GAME_IDS = ['tienlen', 'blackjack', 'poker', 'tictactoe'] as const;
/** The default response time. */
const TURN_MS = 20_000;

const roomWith = (game: GameId, ...ids: string[]) => roomSet(game, {}, ...ids);

function roomSet(game: GameId, settings: Partial<Settings>, ...ids: string[]) {
  const room = new Room('ABCDEF', game, { ...defaultSettings(game), ...settings }, () => {});
  ids.forEach((id) => room.join(id, id));
  ids.slice(1).forEach((id) => room.setReady(id, true));
  return room;
}

test('only the host starts, once everyone is ready', () => {
  const room = roomWith('tienlen', 'a');
  expect(() => room.start('a')).toThrow('one more player');
  room.join('b', 'Bea');
  expect(() => room.start('a')).toThrow('Waiting for Bea');
  room.setReady('b', true);
  expect(() => room.start('b')).toThrow('Only the host');
  room.start('a');
  // A dealt instant win ends the round at once, so check the round and not "playing".
  expect(room.view('a').table!.round).toBe(1);
});

test('a host can start a solo match in Blackjack, but not in Poker', () => {
  expect(() => roomWith('poker', 'a').start('a')).toThrow('one more player');
  const room = roomSet('blackjack', { maxPlayers: 1 }, 'a');
  room.start('a');
  finishRound(room);
  expect(room.view('a')).toMatchObject({ msLeft: 15_000, table: { round: 1, matchActive: true } });
  jest.advanceTimersByTime(15_000);
  expect(room.view('a').table).toMatchObject({ round: 2, playing: true });
});

test('a friend who waits can start a new match once the player of a solo match leaves', () => {
  const room = roomWith('blackjack', 'a');
  room.start('a');
  room.join('b', 'b');
  room.leave('a');
  expect(room.view('b')).toMatchObject({ hostId: 'b', msLeft: null, startBlocked: null, table: { matchActive: false } });
  room.start('b');
  expect(room.view('b').table).toMatchObject({ round: 1, seats: [{ id: 'b', chips: 1000 }] });
});

test('a room has the seats of its game unless the host chose fewer', () => {
  expect(() => roomWith('tienlen', 'a', 'b', 'c', 'd', 'e')).toThrow('full');
  const room = roomSet('poker', { maxPlayers: 3 }, 'a', 'b', 'c');
  expect(() => room.join('d', 'd')).toThrow('This room is full.');
  expect(room.view('b').settings).toEqual({ maxPlayers: 3, responseSeconds: 20 });
  room.leave('b');
  room.join('d', 'd');
  expect(room.players.map((p) => p.id)).toEqual(['a', 'c', 'd']);
});

const CHANGED = { maxPlayers: 3, responseSeconds: 10 } as const;

test('the host changes the settings before the first round, and everyone sees them and stays ready', () => {
  const room = roomWith('blackjack', 'a', 'b', 'c');
  room.setReady('c', false);
  room.changeSettings('a', CHANGED, []);
  for (const id of ['a', 'b', 'c']) {
    expect(room.view(id)).toMatchObject({ settings: CHANGED, players: [{ id: 'a' }, { id: 'b', ready: true }, { id: 'c', ready: false }] });
  }
  expect(() => room.join('d', 'd')).toThrow('This room is full.');
  room.setReady('c', true);
  room.start('a');
  expect(room.view('b').msLeft).toBe(10_000);
});

test('only the current host may change the settings', () => {
  const room = roomWith('poker', 'a', 'b', 'c');
  expect(() => room.changeSettings('b', CHANGED, [])).toThrow('Only the host');
  room.leave('a');
  expect(() => room.changeSettings('c', CHANGED, [])).toThrow('Only the host');
  expect(room.view('b').settings).toEqual(defaultSettings('poker'));
  room.changeSettings('b', CHANGED, []);
  expect(room.view('c').settings).toEqual(CHANGED);
});

test('lowering the maximum removes the newest arrivals until the room fits', () => {
  const room = roomWith('poker', 'a', 'b', 'c', 'd');
  room.changeSettings('a', { maxPlayers: 4, responseSeconds: 10 }, []);
  expect(room.players).toHaveLength(4);
  expect(room.changeSettings('a', { maxPlayers: 2, responseSeconds: 10 }, ['d', 'c'])).toEqual(['c', 'd']);
  expect(room.view('a')).toMatchObject({ settings: { maxPlayers: 2, responseSeconds: 10 }, players: [{ id: 'a' }, { id: 'b', ready: true }] });
  expect(() => room.join('e', 'e')).toThrow('This room is full.');
});

test('a Blackjack host can lower the maximum to one and play solo', () => {
  const room = roomWith('blackjack', 'a', 'b', 'c');
  expect(room.changeSettings('a', { maxPlayers: 1, responseSeconds: 20 }, ['b', 'c'])).toEqual(['b', 'c']);
  expect(room.view('a')).toMatchObject({ hostId: 'a', startBlocked: null, players: [{ id: 'a' }] });
});

test('a host who arrived last is never removed', () => {
  const room = roomWith('poker', 'a', 'b', 'c', 'd');
  // The host role goes to the first connected player, here the newest one.
  room.disconnected('b');
  room.disconnected('c');
  room.leave('a');
  expect(room.view('d').hostId).toBe('d');
  expect(room.changeSettings('d', { maxPlayers: 2, responseSeconds: 10 }, ['c'])).toEqual(['c']);
  expect(room.view('d')).toMatchObject({ hostId: 'd', players: [{ id: 'b' }, { id: 'd' }] });
  // The removed player's lost seat has nothing left to free.
  jest.advanceTimersByTime(RECONNECT_MS);
  expect(room.players.map((p) => p.id)).toEqual(['d']);
});

test('nobody is removed unless the host named exactly the players who would go', () => {
  const room = roomWith('poker', 'a', 'b', 'c');
  const lower = { maxPlayers: 2, responseSeconds: 10 } as const;
  // Someone joined while the host was confirming.
  room.join('d', 'd');
  for (const named of [[], ['c'], ['b', 'c'], ['b', 'c', 'd']]) {
    expect(() => room.changeSettings('a', lower, named)).toThrow('The players in the room have changed');
  }
  // Nobody has to go, so naming someone is out of date too.
  expect(() => room.changeSettings('a', { ...lower, maxPlayers: 4 }, ['d'])).toThrow('The players in the room have changed');
  expect(room.view('a')).toMatchObject({ settings: defaultSettings('poker'), players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] });
});

test('a round that waited only for removed players is dealt to those who stay', () => {
  const room = roomWith('tienlen', 'a', 'b');
  startPlay(room);
  finishRound(room);
  const round = roundOf(room);
  room.join('c', 'c');
  room.join('d', 'd');
  jest.advanceTimersByTime(15_000);
  expect(roundOf(room)).toBe(round);
  room.changeSettings('a', { maxPlayers: 2, responseSeconds: 10 }, ['c', 'd']);
  expect(roundOf(room)).toBe(round + 1);
  expect(room.view('a').table!.seats.map((s) => s.id).sort()).toEqual(['a', 'b']);
});

test.each(['blackjack', 'poker'] as const)('the settings stay the same during a %s match, also between its rounds, and can change after it', (game) => {
  const room = roomWith(game, 'a', 'b');
  room.start('a');
  expect(() => room.changeSettings('a', CHANGED, [])).toThrow('while a match or round is being played');
  finishRound(room);
  expect(room.view('a').table).toMatchObject({ playing: false, matchActive: true });
  expect(() => room.changeSettings('a', CHANGED, [])).toThrow('while a match or round is being played');
  expect(room.view('a').settings).toEqual(defaultSettings(game));
  room.leave('b');
  room.changeSettings('a', CHANGED, []);
  expect(room.view('a').settings).toEqual(CHANGED);
});

test('the settings can change between Tien Len rounds, and the wait carries on', () => {
  const room = roomWith('tienlen', 'a', 'b');
  startPlay(room);
  expect(() => room.changeSettings('a', CHANGED, [])).toThrow('while a match or round is being played');
  finishRound(room);
  const round = roundOf(room);
  jest.advanceTimersByTime(5000);
  room.changeSettings('a', CHANGED, []);
  expect(room.view('b')).toMatchObject({ settings: CHANGED, msLeft: 10_000, players: [{ id: 'a' }, { id: 'b', ready: true }] });
  jest.advanceTimersByTime(9999);
  expect(roundOf(room)).toBe(round);
  jest.advanceTimersByTime(1);
  expect(roundOf(room)).toBe(round + 1);
  // A dealt instant win starts the next wait instead of a turn.
  if (!room.view('a').table!.playing) startPlay(room);
  expect(room.view('b').msLeft).toBe(10_000);
});

test('a dropped player keeps the seat for 30 seconds, then the host role moves on', () => {
  const room = roomWith('tienlen', 'a', 'b', 'c');
  room.disconnected('b');
  jest.advanceTimersByTime(1000);
  room.disconnected('a');
  jest.advanceTimersByTime(RECONNECT_MS - 1001);
  expect(room.view('c')).toMatchObject({ hostId: 'a', players: [{ connected: false }, { connected: false }, { connected: true }] });
  room.reconnected('b');
  jest.advanceTimersByTime(2000);
  expect(room.view('c')).toMatchObject({ hostId: 'b', players: [{ id: 'b', connected: true }, { id: 'c' }] });
});

/** Starts a round that is still being played: a dealt instant win ends a Tien Len round at once, so it deals again. */
function startPlay(room: Room) {
  do room.start('a');
  while (!room.view('a').table!.playing);
}

// In Blackjack the first thing to run out is the time to bet.
test.each(GAME_IDS.flatMap((game) => ([10, 20, 30] as const).map((seconds) => [game, seconds] as const)))(
  'a %s turn runs out after the chosen %i seconds and play goes on', (game, seconds) => {
    const room = roomSet(game, { responseSeconds: seconds }, 'a', 'b');
    startPlay(room);
    const before = room.view('a').table!;
    expect(room.view('b').msLeft).toBe(seconds * 1000);
    jest.advanceTimersByTime(seconds * 1000 - 1);
    expect(room.view('a').table).toEqual(before);
    jest.advanceTimersByTime(1);
    expect(room.view('a').table).not.toEqual(before);
  },
);

test.each(GAME_IDS)('with no limit, a connected player is waited for in %s, however long it takes', (game) => {
  const room = roomSet(game, { responseSeconds: null }, 'a', 'b');
  startPlay(room);
  const before = room.view('a');
  expect(before.msLeft).toBeNull();
  jest.advanceTimersByTime(24 * 60 * 60 * 1000);
  expect(room.view('a')).toEqual(before);
});

test('with no limit, a disconnected player still loses the seat after 30 seconds and play goes on', () => {
  const room = roomSet('poker', { responseSeconds: null }, 'a', 'b', 'c');
  room.start('a');
  const turn = room.view('a').table!.turn!;
  room.disconnected(turn);
  jest.advanceTimersByTime(29_999);
  expect(room.view('a').table!.turn).toBe(turn);
  jest.advanceTimersByTime(1);
  expect(room.players.map((p) => p.id)).not.toContain(turn);
  expect(room.view(room.players[0].id).table).toMatchObject({ playing: true, turn: expect.not.stringMatching(turn) });
});

test('with no limit, the next round is still dealt after 15 seconds', () => {
  const room = roomSet('poker', { responseSeconds: null }, 'a', 'b');
  room.start('a');
  room.act(room.view('a').table!.turn!, { type: 'fold' });
  expect(room.view('b').msLeft).toBe(15_000);
  jest.advanceTimersByTime(15_000);
  expect(room.view('b')).toMatchObject({ msLeft: null, table: { round: 2, playing: true } });
});

test('late arrivals play the next round in Tien Len but wait for the next match in Poker', () => {
  for (const game of ['tienlen', 'poker'] as const) {
    const room = roomWith(game, 'a', 'b');
    room.start('a');
    room.join('c', 'c');
    room.setReady('c', true);
    while (room.view('a').table!.playing) jest.advanceTimersByTime(20_000);
    room.start('a');
    expect(room.view('a').table!.playing || game === 'tienlen').toBe(true);
    const table = room.view('a').table!;
    const ids = table.game === 'tienlen' ? Object.keys(table.points) : table.seats.map((s) => s.id);
    expect(ids.includes('c')).toBe(game === 'tienlen');
  }
});

test('the room is empty, with no timers left, once everyone has gone', () => {
  const room = roomWith('poker', 'a', 'b');
  room.start('a');
  room.leave('a');
  room.disconnected('b');
  jest.advanceTimersByTime(RECONNECT_MS);
  expect(room.players).toHaveLength(0);
  expect(jest.getTimerCount()).toBe(0);
});

/** Lets every turn run out, so the clock stands exactly at the end of the round. */
function finishRound(room: Room) {
  while (room.view('a').table!.playing) jest.advanceTimersByTime(TURN_MS);
}

// Rounds are counted because a dealt instant win ends a Tien Len round at once.
const roundOf = (room: Room) => room.view('a').table!.round;

test.each(['tienlen', 'blackjack', 'poker'] as const)('the next %s round is dealt 15 seconds after the last one ends', (game) => {
  const room = roomWith(game, 'a', 'b');
  room.start('a');
  finishRound(room);
  expect([room.view('a').msLeft, room.view('b').msLeft]).toEqual([15_000, 15_000]);
  jest.advanceTimersByTime(14_999);
  expect(room.view('b').msLeft).toBe(1);
  expect(roundOf(room)).toBe(1);
  jest.advanceTimersByTime(1);
  expect(roundOf(room)).toBe(2);
});

test('a Tien Len round that is due waits until everyone but the host is ready', () => {
  const room = roomWith('tienlen', 'a', 'b');
  room.start('a');
  finishRound(room);
  room.join('c', 'c');
  jest.advanceTimersByTime(15_000);
  expect(roundOf(room)).toBe(1);
  expect(room.view('b')).toMatchObject({ msLeft: null, startBlocked: 'Waiting for c to be ready.' });
  room.setReady('c', true);
  expect(roundOf(room)).toBe(2);
});

test('a Tien Len round that is due waits for a second player', () => {
  const room = roomWith('tienlen', 'a', 'b');
  room.start('a');
  room.leave('b');
  jest.advanceTimersByTime(60_000);
  expect(roundOf(room)).toBe(1);
  room.join('c', 'c');
  expect(roundOf(room)).toBe(1);
  room.setReady('c', true);
  expect(roundOf(room)).toBe(2);
});

test('getting ready early does not shorten the wait', () => {
  const room = roomWith('tienlen', 'a', 'b');
  room.start('a');
  finishRound(room);
  room.setReady('b', false);
  jest.advanceTimersByTime(5000);
  room.setReady('b', true);
  expect(room.view('b').msLeft).toBe(10_000);
  expect(roundOf(room)).toBe(1);
});

test.each(['blackjack', 'poker'] as const)('nothing is dealt before the first %s round or after the match ends', (game) => {
  const room = roomWith(game, 'a', 'b', 'c');
  jest.advanceTimersByTime(60_000);
  expect(room.view('a')).toMatchObject({ msLeft: null, table: null });

  room.start('a');
  room.leave('b');
  room.leave('c');
  expect(room.view('a')).toMatchObject({ msLeft: null, table: { matchActive: false } });
  room.join('d', 'd');
  room.setReady('d', true);
  jest.advanceTimersByTime(60_000);
  expect(roundOf(room)).toBe(1);
  expect(room.view('a').table!.playing).toBe(false);
});

test.each(['blackjack', 'poker'] as const)('a %s match that ends during the wait stops the countdown', (game) => {
  const room = roomWith(game, 'a', 'b');
  room.start('a');
  finishRound(room);
  jest.advanceTimersByTime(5000);
  room.leave('b');
  expect(room.view('a')).toMatchObject({ msLeft: null, table: { matchActive: false } });
  expect(jest.getTimerCount()).toBe(0);
});

test('the host can deal at once, which cancels the countdown', () => {
  const room = roomWith('poker', 'a', 'b');
  room.start('a');
  finishRound(room);
  jest.advanceTimersByTime(5000);
  expect(() => room.start('b')).toThrow('Only the host');
  room.start('a');
  expect(room.view('b')).toMatchObject({ msLeft: 20_000, table: { round: 2, playing: true } });
  jest.advanceTimersByTime(15_000);
  expect(room.view('b')).toMatchObject({ msLeft: 5000, table: { round: 2 } });
});

test('the countdown goes on when the host role passes, and the new host need not be ready', () => {
  const room = roomWith('tienlen', 'a', 'b', 'c');
  room.start('a');
  while (room.view('b').table!.playing) jest.advanceTimersByTime(TURN_MS);
  room.setReady('b', false);
  jest.advanceTimersByTime(5000);
  room.leave('a');
  expect(room.view('b')).toMatchObject({ hostId: 'b', msLeft: 10_000 });
  jest.advanceTimersByTime(10_000);
  expect(room.view('b').table!.round).toBe(2);
});

test('a due round is dealt when the player it waits for loses the seat', () => {
  const room = roomWith('tienlen', 'a', 'b', 'c');
  room.start('a');
  finishRound(room);
  room.setReady('c', false);
  room.disconnected('c');
  jest.advanceTimersByTime(RECONNECT_MS - 1);
  expect(roundOf(room)).toBe(1);
  jest.advanceTimersByTime(1);
  expect(roundOf(room)).toBe(2);
});

test('no timer outlives a room that closes between rounds', () => {
  for (const wait of [5000, 15_000]) {
    const room = roomWith('tienlen', 'a', 'b');
    room.start('a');
    finishRound(room);
    room.setReady('b', false);
    jest.advanceTimersByTime(wait);
    room.leave('a');
    room.leave('b');
    expect(jest.getTimerCount()).toBe(0);
  }
});

/** A Blackjack match in its first round, played by these players. */
function blackjackMatch(settings: Partial<Settings>, ...ids: string[]) {
  const room = roomSet('blackjack', settings, ...ids);
  room.start(ids[0]);
  return room;
}
const seatIds = (room: Room) => {
  const table = room.view('').table!;
  return table.seats.map((s) => s.id);
};
const requestsFor = (room: Room, id: string) => room.view(id).openRequests;

test('an accepted late arrival plays from the next Blackjack round with 1,000 chips, without being ready', () => {
  const room = blackjackMatch({}, 'a');
  room.join('b', 'b');
  expect(room.view('a')).toMatchObject({ myRequest: null, openRequests: [{ id: 'b', msLeft: 10_000 }] });
  expect(room.view('b')).toMatchObject({ myRequest: 'open', openRequests: [] });
  expect(() => room.answer('b', 'b', true)).toThrow('Only the host');
  room.answer('a', 'b', true);
  expect(requestsFor(room, 'a')).toEqual([]);
  expect(() => room.answer('a', 'b', false)).toThrow('no longer open');
  jest.advanceTimersByTime(TURN_MS);
  expect(room.view('b').myRequest).toBe('accepted');
  finishRound(room);
  expect(seatIds(room)).toEqual(['a']);
  const { chips } = (room.view('a').table as BlackjackView).seats[0];
  expect(room.view('b').msLeft).toBe(15_000);
  jest.advanceTimersByTime(15_000);
  expect(room.view('b')).toMatchObject({
    myRequest: null, players: [{ id: 'a' }, { id: 'b', ready: true }], table: { round: 2, phase: 'betting', seats: [{ id: 'a', chips }, { id: 'b', chips: 1000 }] },
  });
});

test('a late arrival who is refused or gets no answer in 10 seconds watches, and can come back to ask again', () => {
  const room = blackjackMatch({ responseSeconds: null }, 'a');
  room.join('b', 'b');
  room.answer('a', 'b', false);
  expect(room.view('b').myRequest).toBe('refused');
  room.leave('b');
  room.join('b', 'b');
  jest.advanceTimersByTime(9999);
  expect(requestsFor(room, 'a')).toEqual([{ id: 'b', msLeft: 1 }]);
  jest.advanceTimersByTime(1);
  expect(requestsFor(room, 'a')).toEqual([]);
  expect(room.view('b').myRequest).toBe('refused');
  expect(() => room.answer('a', 'b', true)).toThrow('no longer open');
  room.act('a', { type: 'bet', amount: 10 });
  while (room.view('a').table!.playing) room.act('a', { type: 'stand' });
  jest.advanceTimersByTime(15_000);
  expect(room.view('a').table!.round).toBe(2);
  expect(seatIds(room)).toEqual(['a']);
  room.leave('b');
  room.join('b', 'b');
  room.answer('a', 'b', true);
  expect(room.view('b').myRequest).toBe('accepted');
});

test('a late arrival accepted after the next deal plays from the round after it', () => {
  const room = blackjackMatch({}, 'a');
  finishRound(room);
  jest.advanceTimersByTime(10_000);
  room.join('b', 'b');
  jest.advanceTimersByTime(5000);
  expect(room.view('a')).toMatchObject({ openRequests: [{ id: 'b', msLeft: 5000 }], table: { round: 2 } });
  room.answer('a', 'b', true);
  expect(seatIds(room)).toEqual(['a']);
  finishRound(room);
  room.start('a');
  expect(seatIds(room)).toEqual(['a', 'b']);
});

test('several late arrivals each have their own 10 seconds and their own answer', () => {
  const room = blackjackMatch({}, 'a');
  room.join('b', 'b');
  jest.advanceTimersByTime(4000);
  room.join('c', 'c');
  room.join('d', 'd');
  expect(requestsFor(room, 'a')).toEqual([{ id: 'b', msLeft: 6000 }, { id: 'c', msLeft: 10_000 }, { id: 'd', msLeft: 10_000 }]);
  room.answer('a', 'd', true);
  jest.advanceTimersByTime(6000);
  expect(requestsFor(room, 'a')).toEqual([{ id: 'c', msLeft: 4000 }]);
  room.answer('a', 'c', true);
  expect(['b', 'c', 'd'].map((id) => room.view(id).myRequest)).toEqual(['refused', 'accepted', 'accepted']);
  finishRound(room);
  room.start('a');
  expect(seatIds(room)).toEqual(['a', 'c', 'd']);
});

test('someone who already played in the match cannot ask for new chips, until the next match', () => {
  const room = blackjackMatch({}, 'a', 'b', 'c');
  room.leave('c');
  room.join('c', 'c');
  expect(room.view('c').myRequest).toBeNull();
  expect(requestsFor(room, 'a')).toEqual([]);
  expect(() => room.answer('a', 'c', true)).toThrow('no longer open');
  finishRound(room);
  room.start('a');
  expect(room.view('c').table).toMatchObject({ seats: [{ id: 'a' }, { id: 'b' }, { id: 'c', chips: 0, out: true }] });
  // The match ends, and in the next one the same person may ask.
  room.leave('b');
  room.leave('c');
  room.start('a');
  room.join('c', 'c');
  expect(room.view('c').myRequest).toBe('open');
});

test('a new host can answer an open request, and the old host cannot', () => {
  const room = blackjackMatch({}, 'a', 'b', 'c');
  room.join('d', 'd');
  jest.advanceTimersByTime(3000);
  room.leave('a');
  expect(requestsFor(room, 'b')).toEqual([{ id: 'd', msLeft: 7000 }]);
  expect(() => room.answer('a', 'd', true)).toThrow('Only the host');
  room.answer('b', 'd', true);
  expect(room.view('d').myRequest).toBe('accepted');
});

test('a request ends when the late arrival leaves, also when accepted but not yet dealt in', () => {
  const room = blackjackMatch({}, 'a');
  room.join('b', 'b');
  room.leave('b');
  expect(requestsFor(room, 'a')).toEqual([]);
  room.join('b', 'b');
  room.answer('a', 'b', true);
  room.leave('b');
  // Never dealt in, so they may ask again.
  room.join('b', 'b');
  expect(requestsFor(room, 'a')).toEqual([{ id: 'b', msLeft: 10_000 }]);
  room.leave('b');
  finishRound(room);
  room.start('a');
  expect(seatIds(room)).toEqual(['a']);
  expect(room.view('a').table).toMatchObject({ matchActive: true });
});

test.each([
  ['a player leaves', (room: Room) => room.leave('b')],
  ['the host ends it', (room: Room) => room.endMatch('a')],
])('requests end with the match, whether open or accepted, when %s', (_, end) => {
  const room = blackjackMatch({}, 'a', 'b');
  room.join('c', 'c');
  room.join('d', 'd');
  room.answer('a', 'd', true);
  end(room);
  expect(room.view('a')).toMatchObject({ openRequests: [], table: { matchActive: false } });
  expect([room.view('c').myRequest, room.view('d').myRequest]).toEqual([null, null]);
  expect(() => room.answer('a', 'c', true)).toThrow('no longer open');
  expect(jest.getTimerCount()).toBe(0);
});

test('when the host leaves a solo match, the late arrival becomes host and can start a match', () => {
  for (const accepted of [false, true]) {
    const room = blackjackMatch({}, 'a');
    room.join('b', 'b');
    if (accepted) room.answer('a', 'b', true);
    room.leave('a');
    expect(room.view('b')).toMatchObject({ hostId: 'b', myRequest: null, openRequests: [], startBlocked: null });
    expect(jest.getTimerCount()).toBe(0);
    room.start('b');
    expect(room.view('b').table).toMatchObject({ round: 1, seats: [{ id: 'b', chips: 1000 }] });
    room.leave('b');
  }
});

test('the 10 seconds of a request leave the turn clock and the next deal alone', () => {
  const room = blackjackMatch({}, 'a');
  jest.advanceTimersByTime(5000);
  room.join('b', 'b');
  expect(room.view('a').msLeft).toBe(15_000);
  jest.advanceTimersByTime(10_000);
  expect(room.view('a')).toMatchObject({ openRequests: [], msLeft: 5000, table: { phase: 'betting' } });
  jest.advanceTimersByTime(5000);
  finishRound(room);
  room.join('c', 'c');
  jest.advanceTimersByTime(10_000);
  expect(room.view('a')).toMatchObject({ openRequests: [], msLeft: 5000, table: { round: 1 } });
  jest.advanceTimersByTime(5000);
  expect(room.view('a').table!.round).toBe(2);
});

test('with no limit, a request that runs out starts no turn clock', () => {
  const room = blackjackMatch({ responseSeconds: null }, 'a');
  room.join('b', 'b');
  expect(room.view('a').msLeft).toBeNull();
  jest.advanceTimersByTime(60_000);
  expect(room.view('a')).toMatchObject({ openRequests: [], msLeft: null, table: { round: 1, phase: 'betting' } });
});

test.each(['tienlen', 'poker'] as const)('a late arrival in %s makes no request', (game) => {
  const room = roomWith(game, 'a', 'b');
  startPlay(room);
  room.join('c', 'c');
  expect(room.view('a').openRequests).toEqual([]);
  expect(room.view('c').myRequest).toBeNull();
});

test('the host ends a Blackjack match during a round or the wait after it, and no clock runs on', () => {
  for (const between of [false, true]) {
    const room = roomWith('blackjack', 'a', 'b');
    room.start('a');
    if (between) finishRound(room);
    expect(() => room.endMatch('b')).toThrow('Only the host can end the match.');
    room.endMatch('a');
    expect(room.view('b')).toMatchObject({ msLeft: null, startBlocked: null, table: { matchActive: false, final: { endedByHost: true } } });
    expect(jest.getTimerCount()).toBe(0);
    room.start('a');
    expect(room.view('b').table).toMatchObject({ round: 1, seats: [{ chips: 1000 }, { chips: 1000 }], final: null });
    room.endMatch('a');
  }
});

test('an eliminated host can still end the match', () => {
  const room = roomWith('blackjack', 'a', 'b', 'c');
  const seatOfHost = () => {
    const table = room.view('a').table!;
    if (table.game !== 'blackjack') throw new Error('wrong game');
    return { ...table, me: table.seats[0] };
  };
  // Betting the most and always hitting soon costs the host all their chips.
  while (!room.view('a').table || !seatOfHost().me.out) {
    room.start('a');
    room.act('a', { type: 'bet', amount: seatOfHost().bets!.max });
    while (seatOfHost().playing) {
      if (seatOfHost().turn === 'a') room.act('a', { type: 'hit' });
      else jest.advanceTimersByTime(TURN_MS);
    }
  }
  expect(seatOfHost().matchActive).toBe(true);
  room.endMatch('a');
  expect(seatOfHost()).toMatchObject({ matchActive: false, final: { endedByHost: true } });
});

/** A Tic-tac-toe Room of a, the host, and b. Draws 0 when the host goes first, and 1 when b does. */
function roomForTwo(settings: Partial<Settings> = {}, chance: Chance = () => 0, game: GameId = 'tictactoe') {
  const room = new Room('ABCDEF', game, { ...defaultSettings(game), ...settings }, () => {}, chance);
  ['a', 'b'].forEach((id) => room.join(id, id));
  room.setReady('b', true);
  return room;
}
const ticTacToe = (room: Room) => room.view('').table as TicTacToeView;

test('who goes first is drawn again for every Tic-tac-toe round', () => {
  const draws = [1, 0, 0, 1];
  const room = roomForTwo({}, (limit) => {
    expect(limit).toBe(2);
    return draws.shift()!;
  });
  for (const first of ['b', 'a', 'a', 'b']) {
    room.start('a');
    expect(ticTacToe(room)).toMatchObject({ turn: first, seats: [{ id: first, mark: 'X' }, { mark: 'O' }] });
    room.act('a', { type: 'giveUp' });
  }
});

test.each([['host', 'a'], ['other', 'b']] as const)('the choice %s holds for every round, without a draw', (first, id) => {
  const room = roomForTwo({ first }, () => {
    throw new Error('nothing to draw');
  });
  for (let round = 1; round <= 3; round++) {
    room.start('a');
    expect(ticTacToe(room)).toMatchObject({ round, turn: id, seats: [{ id, mark: 'X' }, { mark: 'O' }] });
    room.act('a', { type: 'giveUp' });
  }
});

test('the host changes who goes first between rounds, and the wait and the readiness stay', () => {
  const room = roomForTwo({ first: 'host' });
  room.start('a');
  const changed = { ...room.view('a').settings, first: 'other' as const };
  expect(() => room.changeSettings('a', changed, [])).toThrow('while a match or round is being played');
  room.act('b', { type: 'giveUp' });
  jest.advanceTimersByTime(5000);
  expect(() => room.changeSettings('b', changed, [])).toThrow('Only the host');
  room.changeSettings('a', changed, []);
  for (const id of ['a', 'b']) {
    expect(room.view(id)).toMatchObject({ settings: { first: 'other' }, msLeft: 10_000, players: [{ id: 'a' }, { id: 'b', ready: true }] });
  }
  jest.advanceTimersByTime(10_000);
  expect(ticTacToe(room)).toMatchObject({ playing: true, round: 2, turn: 'b' });
});

test.each([['host', 'b'], ['other', 'c']] as const)('after the host has left, the choice %s counts for the new host', (first, id) => {
  const room = roomForTwo({ first });
  room.start('a');
  room.leave('a');
  room.join('c', 'c');
  room.setReady('c', true);
  room.start('b');
  expect(ticTacToe(room)).toMatchObject({ playing: true, round: 2, turn: id });
});

test('the order of a card game stays the order of arrival', () => {
  const room = new Room('ABCDEF', 'poker', defaultSettings('poker'), () => {}, () => 1);
  ['a', 'b'].forEach((id) => room.join(id, id));
  room.setReady('b', true);
  room.start('a');
  expect(room.view('a').table!.seats.map((s) => s.id)).toEqual(['a', 'b']);
});

test('a third person cannot join a Tic-tac-toe room', () => {
  const room = roomForTwo();
  expect(() => room.join('c', 'c')).toThrow('This room is full.');
});

test('the clock restarts for every mark, and running out of time loses the round', () => {
  const room = roomForTwo();
  room.start('a');
  jest.advanceTimersByTime(19_000);
  room.act('a', { type: 'place', square: 0 });
  expect(room.view('a').msLeft).toBe(20_000);
  jest.advanceTimersByTime(20_000);
  expect(ticTacToe(room)).toMatchObject({ playing: false, result: { winner: 'a', reason: 'time' }, points: { a: 1, b: 0 } });
});

test('the next Tic-tac-toe round starts after 15 seconds, or sooner by the host', () => {
  const room = roomForTwo({ responseSeconds: null });
  room.start('a');
  room.act('b', { type: 'giveUp' });
  expect(room.view('b').msLeft).toBe(15_000);
  jest.advanceTimersByTime(14_999);
  expect(ticTacToe(room)).toMatchObject({ playing: false, round: 1 });
  jest.advanceTimersByTime(1);
  expect(ticTacToe(room)).toMatchObject({ playing: true, round: 2, points: { a: 1, b: 0 } });
  room.act('b', { type: 'giveUp' });
  expect(() => room.start('b')).toThrow('Only the host');
  room.start('a');
  expect(ticTacToe(room)).toMatchObject({ playing: true, round: 3, points: { a: 2, b: 0 } });
});

test('30 seconds without a connection loses the round, and coming back sooner does not', () => {
  const room = roomForTwo({ responseSeconds: null });
  room.start('a');
  room.act('a', { type: 'place', square: 7 });
  const before = ticTacToe(room);
  room.disconnected('b');
  jest.advanceTimersByTime(29_999);
  room.reconnected('b');
  jest.advanceTimersByTime(60_000);
  expect(ticTacToe(room)).toEqual(before);
  room.disconnected('b');
  jest.advanceTimersByTime(30_000);
  expect(ticTacToe(room)).toMatchObject({ playing: false, result: { winner: 'a', reason: 'left' }, points: { a: 1 } });
});

test('who stays keeps the room and the points, and a new second player starts at none and must be ready first', () => {
  const room = roomForTwo();
  room.start('a');
  room.leave('a');
  expect(room.view('b')).toMatchObject({ hostId: 'b', startBlocked: 'Waiting for one more player.', table: { result: { winner: 'b', reason: 'left' }, points: { b: 1 } } });
  jest.advanceTimersByTime(60_000);
  room.join('c', 'c');
  expect(ticTacToe(room)).toMatchObject({ playing: false, round: 1 });
  expect(() => room.start('b')).toThrow('Waiting for c to be ready.');
  room.setReady('c', true);
  expect(ticTacToe(room)).toMatchObject({ playing: true, round: 2, points: { b: 1, c: 0 } });
});

const battleship = (room: Room, id = 'a') => room.view(id).table as BattleshipView;
const fleetOf = (room: Room, id: string) => battleship(room, id).fleets[id];

test.each([10, 20, 30, null] as const)('placing a Fleet takes at most 60 seconds with a response time of %s, which applies after it', (responseSeconds) => {
  const room = roomForTwo({ responseSeconds }, () => 0, 'battleship');
  room.start('a');
  expect(room.view('b').msLeft).toBe(60_000);
  jest.advanceTimersByTime(40_000);
  room.act('a', { type: 'random' });
  room.act('a', { type: 'ready' });
  expect(room.view('b').msLeft).toBe(20_000);
  jest.advanceTimersByTime(19_999);
  expect(battleship(room).placing).toBe(true);
  jest.advanceTimersByTime(1);
  expect(room.view('b')).toMatchObject({ msLeft: responseSeconds && responseSeconds * 1000, table: { playing: true, placing: false, turn: 'a', shots: [] } });
  if (responseSeconds !== null) return;
  // With no limit, nobody shoots for a Player.
  const before = room.view('a');
  jest.advanceTimersByTime(24 * 60 * 60 * 1000);
  expect(room.view('a')).toEqual(before);
});

test('placing ends sooner when both are ready, and the next Battleship round follows 15 seconds after the result', () => {
  const room = roomForTwo({}, () => 0, 'battleship');
  room.start('a');
  room.act('a', { type: 'ready' });
  room.act('b', { type: 'ready' });
  expect(room.view('a')).toMatchObject({ msLeft: 20_000, table: { playing: true, placing: false } });
  room.act('b', { type: 'giveUp' });
  expect(room.view('a')).toMatchObject({ msLeft: 15_000, table: { result: { winner: 'a', reason: 'gaveUp' }, points: { a: 1, b: 0 } } });
  jest.advanceTimersByTime(15_000);
  expect(room.view('a')).toMatchObject({ msLeft: 60_000, table: { placing: true, round: 2 } });
});

test('coming back while placing finds the Fleet as it was, and 30 seconds away loses the round', () => {
  const room = roomForTwo({}, () => 0, 'battleship');
  room.start('a');
  const moved = fleetOf(room, 'b').map((ship) => (ship.id === 'destroyer' ? { ...ship, square: 88 } : ship));
  room.act('b', { type: 'arrange', fleet: moved });
  room.disconnected('b');
  jest.advanceTimersByTime(20_000);
  room.reconnected('b');
  expect(fleetOf(room, 'b')).toEqual(moved);
  expect(room.view('b').msLeft).toBe(40_000);
  room.disconnected('b');
  jest.advanceTimersByTime(30_000);
  expect(battleship(room)).toMatchObject({ playing: false, result: { winner: 'a', reason: 'left' }, points: { a: 1 } });
});

/** A Battleship Room in which both Fleets are placed. */
function shooting(settings: Partial<Settings> = {}) {
  const room = roomForTwo({ first: 'host', ...settings }, () => 0, 'battleship');
  room.start('a');
  ['a', 'b'].forEach((id) => room.act(id, { type: 'ready' }));
  return room;
}
/** A square with a ship of this Player, or without one. */
const squareOf = (room: Room, id: string, withShip: boolean) => {
  const ships = fleetOf(room, id).flatMap(shipSquares);
  return withShip ? ships[0] : Array.from({ length: 100 }, (_, square) => square).findLast((square) => !ships.includes(square))!;
};

test.each([['host', 'a'], ['other', 'b']] as const)('with the choice %s, that Player shoots first once the Fleets are placed', (first, id) => {
  expect(battleship(shooting({ first }))).toMatchObject({ placing: false, turn: id });
});

test('who goes first is drawn again for every Battleship round', () => {
  const draws = [1, 0, 0, 1];
  // Everything but a draw between two is about placing the Fleets.
  const room = roomForTwo({}, (limit) => (limit === 2 ? draws.shift()! : 0), 'battleship');
  for (const first of ['b', 'a', 'a', 'b']) {
    room.start('a');
    ['a', 'b'].forEach((id) => room.act(id, { type: 'ready' }));
    expect(battleship(room).turn).toBe(first);
    room.act('a', { type: 'giveUp' });
  }
});

test('with "shoot again" off, a hit passes the turn and restarts the clock, and so does a random Shot', () => {
  const room = shooting({ shootAgain: false });
  jest.advanceTimersByTime(9000);
  room.act('a', { type: 'fire', square: squareOf(room, 'b', true) });
  expect(room.view('b')).toMatchObject({ msLeft: 20_000, table: { turn: 'b', shots: [{ hit: true }] } });
  jest.advanceTimersByTime(20_000);
  // The first free square, where the fixed chance has put a ship too.
  expect(room.view('b')).toMatchObject({ msLeft: 20_000, table: { turn: 'a', shots: [{ by: 'a' }, { by: 'b', hit: true }] } });
});

test('the host changes the Battleship settings between rounds, for the next round and without restarting the wait', () => {
  const room = shooting();
  const changed = { ...room.view('a').settings, first: 'other' as const, shootAgain: false };
  expect(() => room.changeSettings('a', changed, [])).toThrow('while a match or round is being played');
  room.act('a', { type: 'fire', square: squareOf(room, 'b', true) });
  expect(battleship(room).turn).toBe('a');
  room.act('b', { type: 'giveUp' });
  jest.advanceTimersByTime(5000);
  expect(() => room.changeSettings('b', changed, [])).toThrow('Only the host');
  room.changeSettings('a', changed, []);
  for (const id of ['a', 'b']) expect(room.view(id)).toMatchObject({ settings: changed, msLeft: 10_000, players: [{ id: 'a' }, { id: 'b', ready: true }] });
  jest.advanceTimersByTime(10_000);
  ['a', 'b'].forEach((id) => room.act(id, { type: 'ready' }));
  expect(battleship(room)).toMatchObject({ round: 2, turn: 'b' });
  room.act('b', { type: 'fire', square: squareOf(room, 'a', true) });
  expect(battleship(room)).toMatchObject({ turn: 'a', shots: [{ by: 'b', hit: true }] });
});

test('the clock restarts after every Shot, a hit too, and running out of time fires one at random', () => {
  const room = shooting({ responseSeconds: 10 });
  jest.advanceTimersByTime(9000);
  room.act('a', { type: 'fire', square: squareOf(room, 'b', true) });
  expect(room.view('b')).toMatchObject({ msLeft: 10_000, table: { turn: 'a' } });
  jest.advanceTimersByTime(9000);
  room.act('a', { type: 'fire', square: squareOf(room, 'b', false) });
  expect(room.view('b')).toMatchObject({ msLeft: 10_000, table: { turn: 'b' } });
  // A refused Shot does not win time.
  jest.advanceTimersByTime(4000);
  expect(() => room.act('b', { type: 'fire', square: 100 })).toThrow('not a square');
  expect(room.view('b').msLeft).toBe(6000);
  jest.advanceTimersByTime(5999);
  expect(battleship(room).shots).toHaveLength(2);
  jest.advanceTimersByTime(1);
  expect(battleship(room).shots).toHaveLength(3);
  expect(battleship(room).shots[2]).toMatchObject({ by: 'b' });
  expect(room.view('b').msLeft).toBe(10_000);
});

test('while a Player is away their Shots are fired for them, and after 30 seconds they lose the round', () => {
  const room = shooting({ responseSeconds: null });
  room.act('a', { type: 'fire', square: squareOf(room, 'b', false) });
  const before = battleship(room, 'b');
  room.disconnected('b');
  jest.advanceTimersByTime(29_999);
  room.reconnected('b');
  jest.advanceTimersByTime(60_000);
  expect(battleship(room, 'b')).toEqual(before);
  room.disconnected('b');
  jest.advanceTimersByTime(30_000);
  expect(battleship(room)).toMatchObject({ playing: false, result: { winner: 'a', reason: 'left' }, points: { a: 1 } });

  const timed = shooting({ responseSeconds: 10, first: 'other' });
  timed.disconnected('b');
  jest.advanceTimersByTime(10_000);
  expect(battleship(timed)).toMatchObject({ playing: true, shots: [{ by: 'b' }] });
});

test('sinking a Fleet ends the round, and the next one follows after 15 seconds with new Fleets', () => {
  const room = shooting();
  for (const square of fleetOf(room, 'b').flatMap(shipSquares)) room.act('a', { type: 'fire', square });
  expect(room.view('b')).toMatchObject({ msLeft: 15_000, table: { playing: false, result: { winner: 'a', reason: 'sunk' }, points: { a: 1, b: 0 } } });
  jest.advanceTimersByTime(15_000);
  expect(room.view('b')).toMatchObject({ msLeft: 60_000, table: { placing: true, round: 2, shots: [] } });
});
