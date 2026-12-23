import { DECK, parseCards as c } from './cards';
import { BlackjackTable, handTotal, settle } from './blackjack';

/** Cards are drawn from the end: each player's two, then the dealer's two, then hits. */
function deckFor(text: string) {
  const top = c(text);
  return [...DECK.filter((card) => !top.includes(card)), ...top.reverse()];
}
const bet = (amount: number) => ({ type: 'bet', amount });

test.each([['A♠ K♠', 21], ['A♠ A♥', 12], ['A♠ A♥ 9♠', 21], ['10♠ 9♠ A♠', 20], ['K♠ Q♠ 2♠', 22]])('%s totals %i', (cards, total) =>
  expect(handTotal(c(cards))).toBe(total));

test.each([
  ['A♠ K♠', '10♠ 9♠', 'blackjack', 25], ['A♠ K♠', 'A♥ K♥', 'push', 10], ['7♠ 7♥ 7♦', 'A♥ K♥', 'lose', 0],
  ['K♠ 9♠', 'K♥ 8♥', 'win', 20], ['K♠ Q♠ 5♠', 'K♥ 6♥ 10♥', 'lose', 0], ['K♠ 2♠', 'K♥ 6♥ 10♥', 'win', 20],
])('%s against %s: %s', (hand, dealer, outcome, payout) =>
  expect(settle(c(hand), c(dealer), 10)).toEqual({ outcome, payout }));

test('a round: bets, hidden dealer card, double, payout', () => {
  const table = new BlackjackTable();
  table.start(['a', 'b'], deckFor('5♠ 6♠ K♠ 9♠ 10♥ 7♥ 10♦'));
  for (const amount of [9, 101, 10.5, '10', NaN]) expect(() => table.act('a', { type: 'bet', amount })).toThrow('Bet between 10 and 100');
  table.act('a', bet(100));
  expect(() => table.act('a', bet(100))).toThrow('already bet');
  table.act('b', bet(10));
  expect(table.view('a')).toMatchObject({ turn: 'a', dealer: [c('10♥')[0], null], dealerTotal: null, canDouble: true });
  expect(() => table.act('b', { type: 'hit' })).toThrow('not your turn');
  table.act('a', { type: 'double' });
  table.act('b', { type: 'stand' });
  const view = table.view('a');
  expect(view.dealerTotal).toBe(17);
  expect(view.seats.map((s) => [s.result, s.chips])).toEqual([
    [{ outcome: 'win', net: 200 }, 1200],
    [{ outcome: 'win', net: 10 }, 1010],
  ]);
});

test('the clock bets the minimum, then stands', () => {
  const table = new BlackjackTable();
  table.start(['a', 'b'], deckFor('5♠ 6♠ K♠ 9♠ 10♥ 7♥'));
  table.timeout();
  expect(table.view('a').seats.map((s) => s.bet)).toEqual([10, 10]);
  table.timeout();
  table.timeout();
  expect(table.playing).toBe(false);
});

/** Plays one round in which everyone stands. The first two cards of each hand are dealt in seating order. */
function playRound(table: BlackjackTable, cards: string, bets: Record<string, number>) {
  table.start(Object.keys(bets), deckFor(cards));
  for (const [id, amount] of Object.entries(bets)) table.act(id, bet(amount));
  while (table.playing) table.timeout();
}

test('a solo match goes on past 20 rounds, until the dealer has all the player’s chips', () => {
  const table = new BlackjackTable();
  for (let round = 1; round <= 30; round++) {
    playRound(table, '10♠ 9♠ 10♥ 9♥', { a: 100 });
    expect(table.view('a')).toMatchObject({ round, matchActive: true, final: null });
  }
  for (let round = 1; round <= 10; round++) {
    expect(table.matchActive).toBe(true);
    playRound(table, '10♠ 7♠ 10♥ 9♥', { a: 100 });
  }
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'dealer' } });
});

test('friends play past 20 rounds, until one player has chips left and wins', () => {
  const table = new BlackjackTable();
  for (let round = 1; round <= 30; round++) {
    playRound(table, '10♠ 9♠ 10♣ 9♣ 10♥ 9♥', { a: 100, b: 100 });
    expect(table.view('a')).toMatchObject({ round, matchActive: true });
  }
  for (let round = 1; round <= 10; round++) {
    expect(table.matchActive).toBe(true);
    playRound(table, '10♠ 7♠ 10♣ 9♣ 10♥ 9♥', { a: 100, b: 100 });
  }
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'player', winner: 'b' } });
});

test('the dealer wins when the last players run out of chips in the same round', () => {
  const table = new BlackjackTable();
  for (let round = 1; round <= 10; round++) playRound(table, '10♠ 7♠ 10♣ 7♣ 10♥ 9♥', { a: 100, b: 100 });
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'dealer' } });
});

test('when only one player stays, they win and keep their open bet', () => {
  const table = new BlackjackTable();
  table.start(['a', 'b'], [...DECK]);
  table.act('b', bet(50));
  table.leave('a');
  expect(table.view('b')).toMatchObject({ playing: false, matchActive: false, final: { kind: 'player', winner: 'b' } });
  expect(table.view('b').seats[1].chips).toBe(1000);
});

test('a player added to a solo match gets 1,000 chips at the next deal, and makes it a normal match', () => {
  const table = new BlackjackTable();
  playRound(table, '10♠ 9♠ 10♥ 8♥', { a: 100 });
  expect(table.view('a').solo).toBe(true);
  expect(table.lateArrivals.canAdd('b')).toBe(true);
  table.lateArrivals.add('b');
  expect(table.view('a').solo).toBe(false);
  playRound(table, '10♠ 9♠ 10♣ 9♣ 10♥ 9♥', { a: 100, b: 100 });
  expect(table.view('b')).toMatchObject({ round: 2, matchActive: true, seats: [{ id: 'a', chips: 1100 }, { id: 'b', chips: 1000 }] });
  table.leave('b');
  expect(table.view('a')).toMatchObject({ matchActive: false, solo: false, final: { kind: 'player', winner: 'a' } });
});

test('nobody is added during a round, without a match, or twice in one match', () => {
  const table = new BlackjackTable();
  expect(() => table.lateArrivals.add('a')).toThrow('cannot join');
  table.start(['a', 'b', 'c'], [...DECK]);
  table.leave('c');
  expect(() => table.lateArrivals.add('d')).toThrow('cannot join');
  while (table.playing) table.timeout();
  expect([table.lateArrivals.canAdd('b'), table.lateArrivals.canAdd('c'), table.lateArrivals.canAdd('d')]).toEqual([false, false, true]);
  expect(() => table.lateArrivals.add('c')).toThrow('cannot join');
  expect(table.view('c').seats.map((s) => s.id)).toEqual(['a', 'b', 'c']);
});

/** a has this many chips left after losing every round, and b has not lost any. */
function matchWithChips(chips: number) {
  const table = new BlackjackTable();
  for (let left = 1000; left > chips; left -= 100) playRound(table, '10♠ 7♠ 10♣ 9♣ 10♥ 9♥', { a: 100, b: 100 });
  return table;
}

/** a doubles to 25 and is over 21. Then it is b's turn, with 11. */
function bustTheFirst(table: BlackjackTable, amount: number) {
  table.start(['a', 'b'], deckFor('10♠ 5♠ 5♣ 6♣ 10♥ 9♥ K♠ 2♦'));
  table.act('a', bet(amount));
  table.act('b', bet(100));
  table.act('a', { type: 'double' });
}

test('the host ends a match while acting: a hand over 21 has lost its doubled bet, and the other bet goes back', () => {
  const table = new BlackjackTable();
  bustTheFirst(table, 50);
  table.endMatch();
  expect(chipsOf(table)).toEqual([900, 1000]);
  expect(table.view('a')).toMatchObject({
    final: { kind: 'player', winner: 'b', endedByHost: true }, seats: [{ total: 25, bet: 0, result: { outcome: 'lose', net: -100 } }, { bet: 0, result: null }],
  });
});

test('a player left alone wins, but a hand over 21 has lost its bet', () => {
  const table = new BlackjackTable();
  bustTheFirst(table, 100);
  table.leave('b');
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'player', winner: 'a' }, seats: [{ chips: 800 }, { chips: 0 }] });
});

test('the dealer wins when the only player left has lost their last chips', () => {
  const table = matchWithChips(200);
  bustTheFirst(table, 100);
  table.leave('b');
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'dealer', endedByHost: false }, seats: [{ chips: 0, out: true }, { chips: 0 }] });
});

/** Two hands of 11 and 19, against a dealer who holds 17. */
const DOUBLE_DEAL = '5♠ 6♠ K♠ 9♠ 10♥ 7♥ 10♦';
const chipsOf = (table: BlackjackTable) => table.view('a').seats.map((s) => s.chips);

test('the host ends a match while betting: bets go back and a tie for the most chips is a draw', () => {
  const table = new BlackjackTable();
  table.start(['a', 'b'], [...DECK]);
  table.act('b', bet(50));
  table.endMatch();
  expect(chipsOf(table)).toEqual([1000, 1000]);
  expect(table.view('a')).toMatchObject({ playing: false, matchActive: false, final: { kind: 'draw', endedByHost: true } });
});

test('the host ends a match while acting: a doubled bet goes back before the most chips win', () => {
  const table = new BlackjackTable();
  playRound(table, '10♠ 7♠ 10♣ 9♣ 10♥ 8♥', { a: 10, b: 10 });
  expect(chipsOf(table)).toEqual([990, 1010]);
  table.start([], deckFor(DOUBLE_DEAL));
  table.act('a', bet(10));
  table.act('b', bet(100));
  table.act('a', { type: 'double' });
  expect(table.view('b')).toMatchObject({ turn: 'b', seats: [{ chips: 970, bet: 20 }, { chips: 910, bet: 100 }] });
  table.endMatch();
  expect(chipsOf(table)).toEqual([990, 1010]);
  expect(table.view('a')).toMatchObject({ playing: false, turn: null, final: { kind: 'player', winner: 'b', endedByHost: true } });
});

test('the host ends a match between rounds: settled bets do not come back', () => {
  const table = new BlackjackTable();
  playRound(table, '10♠ 7♠ 10♣ 9♣ 10♥ 8♥', { a: 100, b: 10 });
  table.endMatch();
  expect(chipsOf(table)).toEqual([900, 1010]);
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'player', winner: 'b', endedByHost: true } });
  expect(() => table.endMatch()).toThrow('No match is being played.');
});

test('a solo match that the host ends keeps the final chips and has no winner', () => {
  const table = new BlackjackTable();
  playRound(table, '10♠ 9♠ 10♥ 8♥', { a: 100 });
  table.start([], deckFor('5♠ 6♠ 10♥ 7♥'));
  table.act('a', bet(100));
  table.endMatch();
  expect(chipsOf(table)).toEqual([1100]);
  expect(table.view('a')).toMatchObject({ matchActive: false, final: { kind: 'none', endedByHost: true } });
});

test('a player who leaves a solo match ends it without a winner', () => {
  const table = new BlackjackTable();
  table.start(['a'], [...DECK]);
  table.leave('a');
  expect(table.view('b')).toMatchObject({ playing: false, matchActive: false, final: { kind: 'none', endedByHost: false } });
});
