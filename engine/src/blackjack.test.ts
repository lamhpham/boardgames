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

test('after 20 rounds the most chips wins, and a tie is a draw', () => {
  for (const [first, winner] of [[20, 'b'], [10, null]] as const) {
    const table = new BlackjackTable();
    for (let round = 1; round <= 20; round++) {
      expect(round === 1 || table.matchActive).toBe(true);
      table.start(['a', 'b'], deckFor('10♠ 7♠ 10♣ 7♣ 10♥ 9♥'));
      table.act('a', bet(first));
      table.act('b', bet(10));
      table.timeout();
      table.timeout();
    }
    expect(table.matchActive).toBe(false);
    expect(table.view('a').final).toEqual({ winner });
  }
});

test('running out eliminates; everyone out together is a draw', () => {
  const table = new BlackjackTable();
  for (let round = 1; round <= 10; round++) {
    table.start(['a', 'b'], deckFor('10♠ 7♠ 10♣ 7♣ 10♥ 9♥'));
    table.act('a', bet(100));
    table.act('b', bet(100));
    table.timeout();
    table.timeout();
  }
  expect(table.view('a').final).toEqual({ winner: null });
});

test('when only one player stays, they win and keep their open bet', () => {
  const table = new BlackjackTable();
  table.start(['a', 'b'], [...DECK]);
  table.act('b', bet(50));
  table.leave('a');
  expect(table.view('b')).toMatchObject({ playing: false, matchActive: false, final: { winner: 'b' } });
  expect(table.view('b').seats[1].chips).toBe(1000);
});
