import { TicTacToeTable, type Mark } from './ticTacToe';

const SIZE = 15;
/** The square with this name: columns have letters and rows have numbers, as in H8. */
const sq = (name: string) => (Number(name.slice(1)) - 1) * SIZE + name.charCodeAt(0) - 65;

function started(...ids: string[]) {
  const table = new TicTacToeTable();
  table.start(ids.length ? ids : ['a', 'b']);
  const place = (id: string, name: string) => table.act(id, { type: 'place', square: sq(name) });
  return { table, place, view: () => table.view() };
}

/** Places the squares of X and O in turn. X goes first. */
function playOut(table: TicTacToeTable, x: number[], o: number[]) {
  x.forEach((square, i) => {
    table.act('a', { type: 'place', square });
    if (i < o.length) table.act('b', { type: 'place', square: o[i] });
  });
}
const names = (text: string) => text.split(' ').map(sq);
/** Spread out, so that they never make a line. */
const SPREAD = names('A15 C15 E15 G15 I15');

test('whoever comes first plays X and goes first, and the turn alternates', () => {
  const { place, view } = started('b', 'a');
  expect(view()).toMatchObject({ playing: true, round: 1, turn: 'b', last: null, seats: [{ id: 'b', mark: 'X' }, { id: 'a', mark: 'O' }], points: { a: 0, b: 0 } });
  place('b', 'H8');
  expect(view()).toMatchObject({ turn: 'a', last: sq('H8') });
  place('a', 'A1');
  expect(view()).toMatchObject({ turn: 'b', last: sq('A1') });
  expect([view().board[sq('H8')], view().board[sq('A1')], view().board[sq('B1')]]).toEqual(['X', 'O', null]);
});

test.each([
  ['across', 'F8 G8 H8 I8 J8'],
  ['down', 'H6 H7 H8 H9 H10'],
  ['down to the right', 'F6 G7 H8 I9 J10'],
  ['down to the left', 'J6 I7 H8 G9 F10'],
  ['along the top edge', 'A1 B1 C1 D1 E1'],
  ['along the right edge', 'O11 O12 O13 O14 O15'],
  ['into the corner', 'K11 L12 M13 N14 O15'],
])('five in a row %s wins, wherever the last mark goes', (_, text) => {
  for (const last of [0, 2, 4]) {
    const { table, view } = started();
    const line = names(text);
    const x = [...line.filter((_, i) => i !== last), line[last]];
    playOut(table, x, names('A8 C6 E4 M3').slice(0, 4));
    expect(view()).toMatchObject({ playing: false, turn: null, result: { winner: 'a', reason: 'line' }, points: { a: 1, b: 0 } });
    expect([...view().line].sort((a, b) => a - b)).toEqual(line);
  }
});

test('six in a row and a line with both ends blocked win too', () => {
  const six = started();
  playOut(six.table, names('D8 E8 F8 H8 I8 G8'), SPREAD);
  expect(six.view()).toMatchObject({ result: { winner: 'a', reason: 'line' } });
  expect(six.view().line).toHaveLength(6);
  const blocked = started();
  playOut(blocked.table, names('F8 G8 H8 I8 J8'), names('E8 K8 A1 C1'));
  expect(blocked.view().result).toEqual({ winner: 'a', reason: 'line' });
});

test('O can win, and the Points add up over the Rounds', () => {
  const { table, view } = started();
  playOut(table, SPREAD, names('A1 A2 A3 A4 A5'));
  expect(view()).toMatchObject({ result: { winner: 'b', reason: 'line' }, points: { a: 0, b: 1 } });
  table.start(['b', 'a']);
  expect(view()).toMatchObject({ playing: true, round: 2, turn: 'b', result: null, line: [], last: null, points: { a: 0, b: 1 } });
  expect(view().board.every((square) => square === null)).toBe(true);
  table.timeout();
  expect(view().points).toEqual({ a: 1, b: 1 });
});

test.each([
  ['across', 'L3 M3 N3 O3 A4'],
  ['down to the right', 'L3 M4 N5 O6 A8'],
  ['down to the left', 'D3 C4 B5 A6 O6'],
])('a line does not go on over the edge of the board: %s', (_, text) => {
  const { table, view } = started();
  playOut(table, names(text), SPREAD);
  expect(view()).toMatchObject({ playing: true, result: null });
});

test('four in a row does not win', () => {
  const { table, view } = started();
  playOut(table, names('F8 G8 H8 I8'), SPREAD.slice(0, 4));
  expect(view().playing).toBe(true);
});

/** Every row reads XXOO, moved by two in every other row, so no line is longer than two. X has 113 squares and O 112. */
const drawn = (): Mark[] => Array.from({ length: SIZE * SIZE }, (_, i) => (((i % SIZE) + 2 * Math.floor(i / SIZE)) % 4 < 2 ? 'X' : 'O'));
const squaresOf = (board: Mark[], mark: Mark) => board.flatMap((m, i) => (m === mark ? [i] : []));

test('a full board is a draw without Points', () => {
  const { table, view } = started();
  playOut(table, squaresOf(drawn(), 'X'), squaresOf(drawn(), 'O'));
  expect(view().board).toEqual(drawn());
  expect(view()).toMatchObject({ playing: false, turn: null, line: [], result: { winner: null, reason: 'full' }, points: { a: 0, b: 0 } });
});

test('a line completed on the last free square wins', () => {
  const { table, view } = started();
  const board = drawn();
  for (const name of ['C1', 'D1']) board[sq(name)] = 'X';
  for (const name of ['C8', 'I13']) board[sq(name)] = 'O';
  const last = sq('C1');
  playOut(table, [...squaresOf(board, 'X').filter((i) => i !== last), last], squaresOf(board, 'O'));
  expect(view().board).toEqual(board);
  expect(view()).toMatchObject({ result: { winner: 'a', reason: 'line' }, points: { a: 1, b: 0 } });
});

test('running out of time gives the win to the other Player', () => {
  const { table, place, view } = started();
  place('a', 'H8');
  table.timeout();
  expect(view()).toMatchObject({ playing: false, result: { winner: 'a', reason: 'time' }, points: { a: 1, b: 0 } });
  // The clock of an ended Round changes nothing.
  table.timeout();
  expect(view().points).toEqual({ a: 1, b: 0 });
});

test('a Player can give up at any time in the Round, also out of turn', () => {
  for (const [loser, winner] of [['a', 'b'], ['b', 'a']]) {
    const { table, view } = started();
    table.act(loser, { type: 'giveUp' });
    expect(view()).toMatchObject({ playing: false, turn: null, result: { winner, reason: 'gaveUp' }, points: { [winner]: 1, [loser]: 0 } });
  }
});

test('leaving gives the win to who stays, and the Points of who left are gone', () => {
  const { table, view } = started();
  table.leave('b');
  expect(view()).toMatchObject({ playing: false, result: { winner: 'a', reason: 'left' } });
  expect(view().points).toEqual({ a: 1 });
  table.start(['c', 'a']);
  expect(view().points).toEqual({ a: 1, c: 0 });
  // After the result, leaving changes nothing but the Points.
  table.act('c', { type: 'giveUp' });
  table.leave('c');
  expect(view()).toMatchObject({ result: { winner: 'a', reason: 'gaveUp' }, points: { a: 2 } });
});

test('a wrong move gets a message and changes nothing', () => {
  const { table, place, view } = started();
  place('a', 'H8');
  const before = view();
  expect(() => place('a', 'A1')).toThrow('It is not your turn.');
  expect(() => place('b', 'H8')).toThrow('That square is taken.');
  for (const square of [-1, 225, 1.5, '7', null, undefined, 'length']) {
    expect(() => table.act('b', { type: 'place', square })).toThrow('That is not a square on the board.');
  }
  for (const action of [null, 'place', { type: 'fold' }]) expect(() => table.act('b', action)).toThrow('Unknown move.');
  expect(() => place('c', 'A1')).toThrow('You are not in this round.');
  expect(view()).toEqual(before);
  table.act('a', { type: 'giveUp' });
  for (const type of ['place', 'giveUp']) expect(() => table.act('b', { type, square: 0 })).toThrow('You are not in this round.');
});

test('the turn clock restarts for every turn and for the result', () => {
  const { table, place } = started();
  const steps = [table.step];
  place('a', 'H8');
  steps.push(table.step);
  table.timeout();
  steps.push(table.step);
  table.start(['a', 'b']);
  steps.push(table.step);
  expect(new Set(steps).size).toBe(4);
});

test('random Rounds always end', () => {
  for (let round = 0; round < 200; round++) {
    const { table, view } = started();
    const free = Array.from({ length: SIZE * SIZE }, (_, i) => i).sort(() => Math.random() - 0.5);
    while (table.playing) table.act(view().turn!, { type: 'place', square: free.pop() });
    const { result, points, line } = view();
    expect(points[result!.winner ?? 'nobody'] ?? 0).toBe(result!.winner ? 1 : 0);
    expect(line.length >= 5).toBe(result!.reason === 'line');
  }
});
