import { BattleshipTable, type Ship } from './battleship';

/** The square with this name: columns have letters and rows have numbers, as in D7. */
const sq = (name: string) => (Number(name.slice(1)) - 1) * 10 + name.charCodeAt(0) - 65;
const ship = (id: Ship['id'], length: number, name: string, upright = false): Ship => ({ id, length, square: sq(name), upright });

/** Every ship in its own row, with a free row between them. */
const VALID = [ship('carrier', 5, 'A1'), ship('battleship', 4, 'A3'), ship('cruiser', 3, 'A5'), ship('submarine', 3, 'A7'), ship('destroyer', 2, 'A9')];
/** The Fleet above with some ships replaced. */
const fleetWith = (...ships: Ship[]) => VALID.map((old) => ships.find((s) => s.id === old.id) ?? old);
const TOUCHING = fleetWith(ship('destroyer', 2, 'D6'));

const random = (limit: number) => Math.floor(Math.random() * limit);

function started(chance = random) {
  const table = new BattleshipTable(chance);
  table.start(['a', 'b']);
  const arrange = (id: string, fleet: unknown) => table.act(id, { type: 'arrange', fleet });
  const ready = (id: string) => table.act(id, { type: 'ready' });
  return { table, arrange, ready, view: (id = 'a') => table.view(id), own: (id: string) => table.view(id).fleets[id] };
}

/** Marks every square of the ships and around them, on its own reading of the rules. */
function expectValid(fleet: Ship[]) {
  expect(fleet.map((s) => s.length)).toEqual([5, 4, 3, 3, 2]);
  const owner = new Map<string, string>();
  for (const { id, length, square, upright } of fleet) {
    for (let i = 0; i < length; i++) {
      const row = Math.floor(square / 10) + (upright ? i : 0);
      const column = (square % 10) + (upright ? 0 : i);
      expect(row < 10 && column < 10).toBe(true);
      owner.set(row + ',' + column, id);
    }
  }
  expect(owner.size).toBe(17);
  for (const [spot, id] of owner) {
    const [row, column] = spot.split(',').map(Number);
    for (const r of [-1, 0, 1]) for (const c of [-1, 0, 1]) expect([id, undefined]).toContain(owner.get(row + r + ',' + (column + c)));
  }
}

test('a Round starts with both Fleets placed at random, and none of the ships touch', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const { view, own } = started();
    expect(view()).toMatchObject({ playing: true, placing: true, round: 1, turn: null, result: null, points: { a: 0, b: 0 }, seats: [{ id: 'a', ready: false }, { id: 'b', ready: false }] });
    for (const id of ['a', 'b']) {
      expectValid(own(id));
      seen.add(JSON.stringify(own(id)));
    }
  }
  expect(seen.size).toBeGreaterThan(190);
});

test('any source of chance gives a whole Fleet', () => {
  for (const chance of [() => 0, (limit: number) => limit - 1, (limit: number) => Math.floor(limit / 2)]) expectValid(started(chance).own('a'));
});

test('a Player arranges their own Fleet, and "random" gives a new one', () => {
  const { table, arrange, own } = started();
  const other = own('b');
  arrange('a', VALID);
  expect(own('a')).toEqual(VALID);
  const upright = fleetWith(ship('carrier', 5, 'J6', true));
  arrange('a', upright);
  expect(own('a')).toEqual(upright);
  table.act('a', { type: 'random' });
  expect(own('a')).not.toEqual(upright);
  expectValid(own('a'));
  expect(own('b')).toEqual(other);
});

test.each([
  ['side by side', ship('destroyer', 2, 'A8')],
  ['end to end', ship('destroyer', 2, 'D7')],
  ['only diagonally', ship('destroyer', 2, 'D6')],
  ['on top of each other', ship('destroyer', 2, 'B7')],
])('ships that touch %s may be arranged, but are not ready', (_, destroyer) => {
  const { arrange, ready, own, view } = started();
  arrange('a', fleetWith(destroyer));
  expect(own('a')).toEqual(fleetWith(destroyer));
  expect(() => ready('a')).toThrow('Ships cannot touch, not even diagonally.');
  expect(view().seats[0].ready).toBe(false);
});

test('ships at both ends of neighbouring rows do not touch', () => {
  const { arrange, ready, view } = started();
  arrange('a', fleetWith(ship('submarine', 3, 'H5'), ship('destroyer', 2, 'A6'), ship('cruiser', 3, 'A8')));
  ready('a');
  expect(view().seats[0].ready).toBe(true);
});

test.each<[string, unknown]>([
  ['no fleet', undefined],
  ['no list', { length: 5 }],
  ['a missing ship', VALID.slice(1)],
  ['an extra ship', [...VALID, ship('destroyer', 2, 'I9')]],
  ['a ship twice instead of another', [...VALID.slice(1), ship('destroyer', 2, 'I9')]],
  ['an unknown ship', [...VALID.slice(1), { ...VALID[0], id: 'canoe' }]],
  ['a ship that is too long', fleetWith(ship('destroyer', 3, 'A9'))],
  ['a ship that is too short', fleetWith(ship('carrier', 4, 'A1'))],
  ['nothing in place of a ship', [...VALID.slice(1), null]],
  ['a ship over the right edge', fleetWith(ship('carrier', 5, 'G1'))],
  ['a ship over the bottom edge', fleetWith(ship('carrier', 5, 'J7', true))],
  ['a ship above the grid', fleetWith({ ...VALID[0], square: -10 })],
  ['a ship below the grid', fleetWith({ ...VALID[0], square: 100 })],
  ['a square that is not whole', fleetWith({ ...VALID[0], square: 0.5 })],
  ['a square that is text', [{ ...VALID[0], square: '0' }, ...VALID.slice(1)]],
  ['no direction', [{ ...VALID[0], upright: undefined }, ...VALID.slice(1)]],
])('a Fleet with %s is refused and changes nothing', (_, fleet) => {
  const { arrange, view } = started();
  arrange('a', VALID);
  const before = view();
  expect(() => arrange('a', fleet)).toThrow(/^(A fleet has five ships|Every ship must be on the grid)/);
  expect(view()).toEqual(before);
});

test('"ready" locks the Fleet, both see it, and placing ends once both are ready', () => {
  const { table, arrange, ready, view, own } = started();
  arrange('a', VALID);
  ready('a');
  for (const id of ['a', 'b']) expect(view(id)).toMatchObject({ placing: true, seats: [{ id: 'a', ready: true }, { id: 'b', ready: false }] });
  for (const action of [{ type: 'arrange', fleet: TOUCHING }, { type: 'random' }, { type: 'ready' }]) {
    expect(() => table.act('a', action)).toThrow('Your fleet can no longer change.');
  }
  expect(own('a')).toEqual(VALID);
  ready('b');
  expect(view()).toMatchObject({ playing: true, placing: false });
  expect(() => arrange('b', VALID)).toThrow('Your fleet can no longer change.');
});

test('placing has 60 seconds of its own, which one ready Player does not restart, and nothing after it has a limit', () => {
  const { table, ready } = started();
  const { step } = table;
  expect(table.stepSeconds).toBe(60);
  ready('b');
  expect(table).toMatchObject({ step, stepSeconds: 60 });
  ready('a');
  expect(table.step).not.toBe(step);
  expect(table.stepSeconds).toBeNull();
});

test('when time runs out, a valid Fleet stays and one with touching ships is replaced', () => {
  const { table, arrange, view, own } = started();
  arrange('a', VALID);
  arrange('b', TOUCHING);
  table.timeout();
  expect(view()).toMatchObject({ playing: true, placing: false });
  expect(own('a')).toEqual(VALID);
  expectValid(own('b'));
});

test('a Player can give up while placing and after it, also when ready', () => {
  for (const readies of [[], ['a'], ['a', 'b']]) {
    const { table, ready, view } = started();
    readies.forEach(ready);
    table.act('a', { type: 'giveUp' });
    expect(view()).toMatchObject({ playing: false, placing: false, result: { winner: 'b', reason: 'gaveUp' }, points: { a: 0, b: 1 } });
    const ended = view();
    // The clock of an ended Round changes nothing.
    table.timeout();
    expect(view()).toEqual(ended);
  }
});

test('leaving gives the Round to who stays, and the next one starts with new Fleets', () => {
  const { table, arrange, ready, view, own } = started();
  arrange('a', VALID);
  ready('a');
  table.leave('b');
  expect(view()).toMatchObject({ playing: false, placing: false, result: { winner: 'a', reason: 'left' }, points: { a: 1 } });
  table.start(['c', 'a']);
  expect(view()).toMatchObject({ playing: true, placing: true, round: 2, result: null, seats: [{ id: 'c', ready: false }, { id: 'a', ready: false }], points: { a: 1, c: 0 } });
  expect(own('a')).not.toEqual(VALID);
  expect(Object.keys(view().fleets)).toEqual(['a']);
});

test('before the result nothing about the other Fleet is in the view, and after it both Fleets are', () => {
  const { table, arrange, ready, view, own } = started();
  arrange('b', VALID);
  const before = view('a');
  // Whatever the other Player does with their Fleet, the view stays exactly the same.
  arrange('b', TOUCHING);
  expect(view('a')).toEqual(before);
  table.act('b', { type: 'random' });
  expect(view('a')).toEqual(before);
  expect(before.fleets).toEqual({ a: own('a') });
  expect(view('someone else').fleets).toEqual({});
  ready('b');
  expect(view('a').fleets).toEqual({ a: own('a') });
  ready('a');
  expect(view('a').fleets).toEqual({ a: own('a') });
  const both = { a: own('a'), b: own('b') };
  table.act('a', { type: 'giveUp' });
  for (const id of ['a', 'b']) expect(view(id).fleets).toEqual(both);
});

test('an unknown move and a stranger are refused', () => {
  const { table, view } = started();
  const before = view();
  for (const action of [null, 'ready', { type: 'place', square: 0 }]) expect(() => table.act('a', action)).toThrow('Unknown move.');
  expect(() => table.act('c', { type: 'ready' })).toThrow('You are not in this round.');
  expect(view()).toEqual(before);
});
