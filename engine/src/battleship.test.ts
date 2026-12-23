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

function started(chance = random, shootAgain = true) {
  const table = new BattleshipTable(chance);
  table.start(['a', 'b'], [], { shootAgain });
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

test('placing has 60 seconds of its own, which one ready Player does not restart, and the Response Time applies after it', () => {
  const { table, ready } = started();
  const { step } = table;
  expect(table.stepSeconds).toBe(60);
  ready('b');
  expect(table).toMatchObject({ step, stepSeconds: 60 });
  ready('a');
  expect(table.step).not.toBe(step);
  expect(table.stepSeconds).toBeUndefined();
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
  table.start(['c', 'a'], [], { shootAgain: true });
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

/** Both Fleets are placed, and a shoots first. Without another Fleet, b has the valid one above. */
function shooting(fleet = VALID, chance = random, shootAgain = true) {
  const game = started(chance, shootAgain);
  game.arrange('a', VALID);
  game.arrange('b', fleet);
  ['a', 'b'].forEach(game.ready);
  const fire = (id: string, ...names: string[]) => names.forEach((name) => game.table.act(id, { type: 'fire', square: sq(name) }));
  return { ...game, fire };
}
const CARRIER = ['A1', 'B1', 'C1', 'D1', 'E1'];
/** Every square of the valid Fleet, with its last ship last. */
const ALL_SHIPS = [...CARRIER, 'A3', 'B3', 'C3', 'D3', 'A5', 'B5', 'C5', 'A7', 'B7', 'C7', 'A9', 'B9'];

test('whoever goes first shoots first, a hit gives another turn, a miss passes it, and both see every Shot', () => {
  const { table, view, fire } = shooting();
  expect(view()).toMatchObject({ turn: 'a', shots: [] });
  const steps = [table.step];
  const shots: unknown[] = [];
  for (const [by, name, hit, next] of [['a', 'C1', true, 'a'], ['a', 'J10', false, 'b'], ['b', 'J10', false, 'a'], ['a', 'D2', false, 'b'], ['b', 'B9', true, 'b']] as const) {
    fire(by, name);
    shots.push({ by, square: sq(name), hit });
    for (const id of ['a', 'b']) expect(view(id)).toMatchObject({ playing: true, turn: next, shots });
    // The Response Time starts again, also when the same Player shoots again.
    expect(steps).not.toContain(table.step);
    steps.push(table.step);
  }
});

test('with "shoot again" off, every Shot passes the turn, also a hit, a sunk ship and a random one, and the last ship still ends the Round', () => {
  let draw = random;
  const { table, view, fire } = shooting(VALID, (limit) => draw(limit), false);
  const { step } = table;
  fire('a', 'A9');
  expect(view()).toMatchObject({ turn: 'b', shots: [{ by: 'a', hit: true }] });
  expect(table.step).not.toBe(step);
  fire('b', 'J10');
  fire('a', 'B9');
  expect(view()).toMatchObject({ turn: 'b', fleets: { b: [{ id: 'destroyer' }] } });
  // The first free square is a hit for both.
  draw = () => 0;
  table.timeout();
  expect(view()).toMatchObject({ turn: 'a' });
  table.timeout();
  expect(view()).toMatchObject({ turn: 'b' });
  expect(view().shots.slice(-2)).toEqual([{ by: 'b', square: sq('A1'), hit: true }, { by: 'a', square: sq('A1'), hit: true }]);
  // Every square but the ships and J10, which is taken.
  const misses = Array.from({ length: 100 }, (_, square) => square).filter((square) => square !== sq('J10') && !ALL_SHIPS.map(sq).includes(square));
  for (const name of ALL_SHIPS.slice(1, -2)) {
    table.act('b', { type: 'fire', square: misses.pop() });
    fire('a', name);
  }
  expect(view()).toMatchObject({ playing: false, result: { winner: 'a', reason: 'sunk' } });
});

test('"shoot again" can differ from Round to Round', () => {
  const { table, view, ready, fire } = shooting(VALID, random, false);
  fire('a', 'A1');
  expect(view().turn).toBe('b');
  table.act('b', { type: 'giveUp' });
  table.start(['a', 'b'], [], { shootAgain: true });
  table.act('b', { type: 'arrange', fleet: VALID });
  ['a', 'b'].forEach(ready);
  fire('a', 'A1');
  expect(view().turn).toBe('a');
});

test('a Shot before both are ready, out of turn, off the grid or at a square already shot is refused and changes nothing', () => {
  const early = started();
  expect(() => early.table.act('a', { type: 'fire', square: 0 })).toThrow('Both fleets must be in place first.');
  expect(early.view()).toMatchObject({ placing: true, shots: [] });

  const { table, view, fire } = shooting();
  fire('a', 'A1', 'J10');
  fire('b', 'J10');
  const { step } = table;
  const before = [view('a'), view('b')];
  expect(() => fire('b', 'E5')).toThrow('It is not your turn.');
  for (const square of [-1, 100, 0.5, NaN, '5', null, undefined, [5]]) {
    expect(() => table.act('a', { type: 'fire', square })).toThrow('That is not a square on the grid.');
  }
  // A hit and a miss.
  for (const name of ['A1', 'J10']) expect(() => fire('a', name)).toThrow('You have already shot at that square.');
  expect([view('a'), view('b')]).toEqual(before);
  expect(table.step).toBe(step);
});

test('a ship appears whole to the other Player once it is sunk, and nothing around it is marked', () => {
  const { view, fire, own } = shooting();
  fire('a', ...CARRIER.slice(1));
  expect(view('a').fleets).toEqual({ a: own('a') });
  fire('a', 'A1');
  expect(view('a').fleets).toEqual({ a: own('a'), b: [VALID[0]] });
  expect(view('a')).toMatchObject({ turn: 'a', result: null });
  expect(view('a').shots.map((shot) => shot.square).sort((x, y) => x - y)).toEqual(CARRIER.map(sq));
  expect(view('b').fleets).toEqual({ b: VALID });
});

test('the view gives nothing away about a ship that is not sunk, also when it is hit', () => {
  // The same Shots have the same outcome on both Fleets, although four ships lie elsewhere.
  const views = [VALID, fleetWith(ship('battleship', 4, 'A3', true), ship('cruiser', 3, 'H4'), ship('submarine', 3, 'J7', true), ship('destroyer', 2, 'E9'))].map((fleet) => {
    const { view, fire } = shooting(fleet);
    fire('a', ...CARRIER, 'A3', 'J1');
    return view('a');
  });
  expect(views[0]).toEqual(views[1]);
  expect(views[0].fleets.b).toEqual([VALID[0]]);
});

test('the Round ends as soon as a Fleet is sunk, with 1 Point for who sank it, and both see both Fleets', () => {
  const { table, view, fire } = shooting();
  fire('a', 'J10');
  fire('b', ...ALL_SHIPS.slice(0, -1));
  expect(view()).toMatchObject({ playing: true, result: null, turn: 'b' });
  fire('b', ALL_SHIPS.at(-1)!);
  for (const id of ['a', 'b']) {
    expect(view(id)).toMatchObject({ playing: false, turn: null, result: { winner: 'b', reason: 'sunk' }, points: { a: 0, b: 1 }, fleets: { a: VALID, b: VALID } });
    expect(view(id).shots).toHaveLength(18);
  }
  expect(() => fire('b', 'J1')).toThrow('You are not in this round.');
  table.start(['b', 'a'], [], { shootAgain: true });
  expect(view()).toMatchObject({ placing: true, turn: null, shots: [], points: { a: 0, b: 1 } });
});

test('giving up or leaving while shooting gives the win to the other Player, and shows both Fleets', () => {
  for (const loser of ['a', 'b']) for (const reason of ['gaveUp', 'left']) {
    const { table, view, fire } = shooting();
    fire('a', 'A1');
    const winner = loser === 'a' ? 'b' : 'a';
    if (reason === 'left') table.leave(loser);
    else table.act(loser, { type: 'giveUp' });
    expect(view(winner)).toMatchObject({ playing: false, turn: null, result: { winner, reason }, fleets: { a: VALID, b: VALID } });
    expect(view(winner).points[winner]).toBe(1);
  }
});

test('when time runs out, a random Shot at a free square follows the same rules', () => {
  let draw = random;
  const limits: number[] = [];
  const { table, view, fire } = shooting(VALID, (limit) => {
    limits.push(limit);
    return draw(limit);
  });
  fire('a', 'A1', 'B1');
  limits.length = 0;
  // The first free square, which is a hit, and then the last one.
  draw = () => 0;
  table.timeout();
  expect(view()).toMatchObject({ turn: 'a' });
  draw = (limit) => limit - 1;
  table.timeout();
  expect(view()).toMatchObject({ turn: 'b' });
  table.timeout();
  expect(view().shots.slice(2)).toEqual([{ by: 'a', square: sq('C1'), hit: true }, { by: 'a', square: sq('J10'), hit: false }, { by: 'b', square: sq('J10'), hit: false }]);
  expect(limits).toEqual([98, 97, 100]);
  // It can also sink the last ship: 65 free squares come before B9.
  fire('a', ...ALL_SHIPS.slice(3, -1));
  draw = () => 65;
  table.timeout();
  expect(view()).toMatchObject({ playing: false, result: { winner: 'a', reason: 'sunk' }, points: { a: 1 } });
});

test.each([['chosen', true], ['automatic', true], ['chosen', false], ['automatic', false]] as const)('random Rounds with %s Shots and "shoot again" %s always end with a sunk Fleet', (kind, shootAgain) => {
  for (let round = 0; round < 50; round++) {
    const { table, view, ready } = started(random, shootAgain);
    if (kind === 'chosen') ['a', 'b'].forEach(ready);
    const free: Record<string, number[]> = { a: [], b: [] };
    for (const id of ['a', 'b']) free[id] = Array.from({ length: 100 }, (_, i) => i).sort(() => Math.random() - 0.5);
    // Every step fires one Shot, except the end of placing.
    for (let step = 0; step < 201 && table.playing; step++) {
      if (kind === 'automatic') table.timeout();
      else table.act(view().turn!, { type: 'fire', square: free[view().turn!].pop() });
    }
    const { playing, result, shots, points } = view();
    expect({ playing, reason: result?.reason }).toEqual({ playing: false, reason: 'sunk' });
    expect(shots.filter((shot) => shot.hit && shot.by === result!.winner)).toHaveLength(17);
    expect(points[result!.winner!]).toBe(1);
  }
});

test('an unknown move and a stranger are refused', () => {
  const { table, view } = started();
  const before = view();
  for (const action of [null, 'ready', { type: 'place', square: 0 }]) expect(() => table.act('a', action)).toThrow('Unknown move.');
  expect(() => table.act('c', { type: 'ready' })).toThrow('You are not in this round.');
  expect(view()).toEqual(before);
});
