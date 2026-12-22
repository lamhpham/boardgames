import { DECK, parseCards as c } from './cards';
import { blindsFor, evaluate, PokerTable, sidePots } from './poker';

function deckFor(text: string) {
  const top = c(text);
  return [...DECK.filter((card) => !top.includes(card)), ...top.reverse()];
}
const call = { type: 'call' };
const check = { type: 'check' };
const fold = { type: 'fold' };
const raise = (to: number) => ({ type: 'raise', to });
const chips = (t: PokerTable) => t.view('x').seats.map((s) => s.chips);

test.each([
  ['A♠ K♠ Q♠ J♠ 10♠ 2♥ 3♥', 'Straight flush'], ['9♠ 9♥ 9♦ 9♣ 2♠ 3♠ 4♠', 'Four of a kind'],
  ['9♠ 9♥ 9♦ 4♣ 4♠ 3♠ 2♠', 'Full house'], ['A♠ 9♠ 7♠ 4♠ 2♠ K♥ Q♥', 'Flush'],
  ['A♠ 2♥ 3♦ 4♣ 5♠ K♥ K♦', 'Straight'], ['9♠ 9♥ 9♦ 4♣ 5♠ K♠ 2♥', 'Three of a kind'],
  ['9♠ 9♥ 4♦ 4♣ 5♠ K♠ 2♥', 'Two pair'], ['9♠ 9♥ 4♦ 7♣ 5♠ K♠ 2♥', 'Pair'], ['9♠ J♥ 4♦ 7♣ 5♠ K♠ 2♥', 'High card'],
])('%s is %s', (cards, name) => expect(evaluate(c(cards)).name).toBe(name));

test('hands compare by kicker, and the wheel is the lowest straight', () => {
  const score = (cards: string) => evaluate(c(cards)).score;
  expect(score('A♠ A♥ K♦ 7♣ 5♠')).toBeGreaterThan(score('A♦ A♣ Q♦ J♣ 10♠'));
  expect(score('2♠ 3♥ 4♦ 5♣ 6♠')).toBeGreaterThan(score('A♠ 2♥ 3♦ 4♣ 5♠'));
  expect(score('3♠ 3♥ 2♦ 2♣ A♠')).toBeLessThan(score('4♠ 4♥ 2♦ 2♣ 5♠'));
});

test('side pots', () => {
  const paid = new Map([['a', 50], ['b', 100], ['c', 200], ['d', 20]]);
  expect(sidePots(paid, ['a', 'b', 'c'])).toEqual([
    { amount: 170, players: ['a', 'b', 'c'] },
    { amount: 100, players: ['b', 'c'] },
    { amount: 100, players: ['c'] },
  ]);
  // c left after paying the most.
  expect(sidePots(paid, ['a', 'b'])).toEqual([{ amount: 170, players: ['a', 'b'] }, { amount: 200, players: ['b'] }]);
});

test('blinds double every five rounds', () => {
  expect([1, 5, 6, 11].map((r) => blindsFor(r).big)).toEqual([10, 10, 20, 40]);
});

test('three players: blinds, order, hidden cards and a showdown', () => {
  const table = new PokerTable();
  table.start(['a', 'b', 'c'], deckFor('A♠ A♥ K♠ K♥ 7♠ 2♥ 3♦ 8♣ 9♦ J♣ 4♥'));
  expect(table.view('a')).toMatchObject({ button: 'a', turn: 'a', pot: 15, options: { toCall: 10, raise: { min: 20, max: 1000 } } });
  expect(table.view('a').seats.map((s) => s.cards !== null)).toEqual([true, false, false]);
  expect(table.view('b').options).toBeNull();
  expect(() => table.act('b', call)).toThrow('not your turn');
  for (const to of [15, 1001, 20.5, '20']) expect(() => table.act('a', { type: 'raise', to })).toThrow('Raise to between');
  table.act('a', raise(30));
  table.act('b', call);
  table.act('c', fold);
  expect(table.view('a')).toMatchObject({ turn: 'b', pot: 70 });
  expect(table.view('a').board).toHaveLength(3);
  for (let street = 0; street < 3; street++) {
    table.act('b', check);
    table.act('a', check);
  }
  expect(table.view('c').results).toEqual([{ id: 'a', won: 70, hand: 'Pair' }]);
  expect(table.view('c').seats.map((s) => s.cards !== null)).toEqual([true, true, true]);
  expect(table.view('a').seats[2].cards).toBeNull();
  expect(chips(table)).toEqual([1040, 970, 990]);
});

test('the big blind may raise when everyone just calls', () => {
  const table = new PokerTable();
  table.start(['a', 'b'], [...DECK]);
  expect(table.view('a')).toMatchObject({ button: 'a', turn: 'a' });
  table.act('a', call);
  expect(table.view('b').options).toEqual({ toCall: 0, raise: { min: 20, max: 1000 } });
  table.act('b', check);
  expect(table.view('b').turn).toBe('b');
});

test('all in runs out the board and ends the match', () => {
  const table = new PokerTable();
  table.start(['a', 'b'], deckFor('A♠ A♥ K♠ K♥ 7♠ 2♥ 3♦ 8♣ 9♦'));
  table.act('a', raise(1000));
  expect(table.view('b').options).toEqual({ toCall: 990, raise: null });
  table.act('b', call);
  expect(table.view('b')).toMatchObject({ playing: false, matchActive: false, final: { winner: 'a' } });
  expect(chips(table)).toEqual([2000, 0]);
});

test('the part of an all-in nobody could call goes back and is not a win', () => {
  const table = new PokerTable();
  table.start(['a', 'b', 'c'], deckFor('K♠ K♥ A♠ A♥ Q♠ Q♥ 7♠ 2♥ 3♦ 8♣ 9♦'));
  table.leave('c');
  table.act('a', raise(100));
  table.act('b', call);
  for (let street = 0; street < 3; street++) {
    table.act('b', check);
    table.act('a', check);
  }
  // b now has 1110 chips and a has 900.
  table.start([], deckFor('K♠ K♥ Q♠ Q♥ 7♠ 2♥ 3♦ 8♣ 9♦'));
  table.act('b', raise(1110));
  table.act('a', call);
  expect(table.view('b')).toMatchObject({ pot: 1800, results: [{ id: 'a', won: 1800, hand: 'Pair' }] });
  expect(chips(table)).toEqual([1800, 210, 0]);
});

test('the big blind takes the button when play drops to two', () => {
  const table = new PokerTable();
  table.start(['a', 'b', 'c'], deckFor('K♠ K♥ Q♠ Q♥ A♠ A♥ 7♠ 2♥ 3♦ 8♣ 9♦'));
  table.act('a', raise(1000));
  table.act('b', fold);
  table.act('c', call);
  table.start([], [...DECK]);
  expect(table.view('b')).toMatchObject({ button: 'c', turn: 'c' });
  expect(table.view('b').seats.map((s) => s.bet)).toEqual([0, 10, 5]);
});

test.each([
  ['add up to a full raise', 205, { min: 595, max: 2310 }],
  ['stay below a full raise', 210, null],
])('short all-ins that %s decide whether the raiser may raise again', (_, to, expected) => {
  const table = new PokerTable();
  table.start(['a', 'b', 'c', 'd'], deckFor('K♠ K♥ Q♠ Q♥ J♠ J♥ A♠ A♥ 7♠ 2♥ 3♦ 8♣ 9♦'));
  table.act('d', raise(600));
  table.act('a', call);
  table.act('b', call);
  table.act('c', fold);
  table.act('b', check);
  table.act('d', raise(100));
  table.act('a', call);
  table.act('b', fold);
  for (const id of ['d', 'a', 'd', 'a']) table.act(id, check);
  expect(chips(table)).toEqual([300, 400, 990, 2310]);

  table.start([], [...DECK]);
  for (const id of ['a', 'b', 'c']) table.act(id, call);
  table.act('d', raise(to));
  table.act('a', raise(300));
  table.act('b', raise(400));
  table.act('c', call);
  expect(table.view('d').options).toEqual({ toCall: 400 - to, raise: expected });
});

test('winning by folds does not show the cards', () => {
  const table = new PokerTable();
  table.start(['a', 'b'], [...DECK]);
  table.timeout();
  expect(table.view('a').results).toEqual([{ id: 'b', won: 15, hand: '' }]);
  expect(table.view('a').seats[1].cards).toBeNull();
});

test('a leaver folds, their bet stays in, and they are eliminated', () => {
  const table = new PokerTable();
  table.start(['a', 'b', 'c'], [...DECK]);
  table.act('a', raise(100));
  table.leave('a');
  expect(table.view('b')).toMatchObject({ turn: 'b', pot: 115 });
  table.leave('c');
  expect(table.view('b')).toMatchObject({ playing: false, final: { winner: 'b' } });
  expect(chips(table)).toEqual([0, 1110, 0]);
});

test('random matches finish and never create or lose chips', () => {
  for (let match = 0; match < 60; match++) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, 2 + (match % 5));
    const table = new PokerTable();
    for (let round = 0; round === 0 || table.matchActive; round++) {
      if (round > 300) throw new Error('Match never ends');
      table.start(ids, [...DECK].sort(() => Math.random() - 0.5));
      for (let i = 0; table.playing; i++) {
        if (i > 500) throw new Error('Round never ends');
        const turn = table.view('').turn!;
        const { toCall, raise: r } = table.view(turn).options!;
        const roll = Math.random();
        if (r && roll < 0.3) table.act(turn, raise(r.min + Math.floor(Math.random() ** 3 * (r.max - r.min + 1))));
        else if (toCall > 0) table.act(turn, roll < 0.5 ? fold : call);
        else table.act(turn, check);
      }
      expect(chips(table).reduce((a, b) => a + b)).toBe(ids.length * 1000);
    }
    expect(table.view('').final).not.toBeNull();
  }
});
