import { RECONNECT_MS, Room } from './room';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function roomWith(game: 'tienlen' | 'poker', ...ids: string[]) {
  const room = new Room('ABCDEF', game, () => {});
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
  expect(room.view('a').table!.playing).toBe(true);
});

test('a room has a seat limit', () => {
  expect(() => roomWith('tienlen', 'a', 'b', 'c', 'd', 'e')).toThrow('full');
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

test('turns run out after 20 seconds and play goes on', () => {
  const room = roomWith('tienlen', 'a', 'b');
  room.start('a');
  // A dealt instant win ends the round at once, so deal again.
  while (!room.view('a').table!.playing) room.start('a');
  const before = room.view('a').table!;
  jest.advanceTimersByTime(19_999);
  expect(room.view('a').table).toEqual(before);
  jest.advanceTimersByTime(1);
  expect(room.view('a').table).not.toEqual(before);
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
